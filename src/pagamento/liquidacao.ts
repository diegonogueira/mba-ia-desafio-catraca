import type pg from 'pg';
import { emTransacao } from '../db/tx.ts';
import { travarEvento } from '../eventos/repo.ts';
import type { StatusIngresso } from '../ingressos/repo.ts';
import type { ResultadoCobranca } from './gateway.ts';

const INTERVALO_MS = 200;
const EVENTOS_SIMULTANEOS = 4;
/** Conexões que o liquidador usa: uma por evento em andamento e uma para a busca. */
export const CONEXOES_LIQUIDACAO = EVENTOS_SIMULTANEOS + 1;

const STATUS_FINAL: Record<ResultadoCobranca, StatusIngresso> = { aprovado: 'confirmed', recusado: 'declined' };
const TRAVA_OCUPADA = '55P03'; // lock_not_available

type AoFalhar = (erro: unknown, eventoId?: string) => void;

/** Aplica a resposta do gateway. Pode ser repetida: só a primeira vez tem efeito. */
async function liquidarCobranca(pool: pg.Pool, eventoId: string, ingressoId: string): Promise<void> {
  await emTransacao(pool, async (tx) => {
    await tx.query(`SET LOCAL lock_timeout = '1s'`);
    await travarEvento(tx, eventoId);
    const { rows } = await tx.query<{ resultado: ResultadoCobranca }>(
      `UPDATE cobrancas SET processada_em = clock_timestamp()
       WHERE ingresso_id = $1 AND processada_em IS NULL RETURNING resultado`,
      [ingressoId],
    );
    if (!rows[0]) return;
    // Ingresso que já saiu de pendente, por cancelamento do evento, fica como está.
    await tx.query(`UPDATE ingressos SET status = $2 WHERE id = $1 AND status = 'pending'`, [
      ingressoId,
      STATUS_FINAL[rows[0].resultado],
    ]);
  });
}

/** Liquida as cobranças vencidas do evento, uma transação para cada. Devolve false se alguma ficou para depois. */
export async function liquidarEvento(
  pool: pg.Pool,
  eventoId: string,
  aoFalhar: AoFalhar,
  parar = () => false,
): Promise<boolean> {
  const { rows } = await pool.query<{ ingressoId: string }>(
    `SELECT c.ingresso_id AS "ingressoId" FROM cobrancas c JOIN ingressos i ON i.id = c.ingresso_id
     WHERE i.evento_id = $1 AND c.processada_em IS NULL AND c.responder_em <= now() ORDER BY c.responder_em`,
    [eventoId],
  );
  let completo = true;
  for (const { ingressoId } of rows) {
    if (parar()) return false;
    try {
      await liquidarCobranca(pool, eventoId, ingressoId);
    } catch (erro) {
      completo = false;
      aoFalhar(erro, eventoId);
      // As outras cobranças do evento esperariam pela mesma trava.
      if ((erro as { code?: string }).code === TRAVA_OCUPADA) break;
    }
  }
  return completo;
}

export type Liquidador = { iniciar: () => void; parar: () => Promise<void> };

/**
 * Busca cobranças vencidas a cada 200 ms. Cada evento é liquidado à parte, e a busca não espera por ele:
 * um evento travado ocupa só o próprio lugar. Um evento nunca tem duas liquidações ao mesmo tempo aqui.
 */
export function criarLiquidador(pool: pg.Pool, aoFalhar: AoFalhar): Liquidador {
  const emAndamento = new Map<string, Promise<void>>();
  /** Eventos cuja última tentativa falhou: vão para o fim da fila, para não tomar o lugar dos demais. */
  const adiados = new Set<string>();
  let parado = false;
  let espera: NodeJS.Timeout | undefined;
  let busca = Promise.resolve();

  async function liquidar(eventoId: string): Promise<void> {
    try {
      if (await liquidarEvento(pool, eventoId, aoFalhar, () => parado)) adiados.delete(eventoId);
      else adiados.add(eventoId);
    } catch (erro) {
      adiados.add(eventoId);
      aoFalhar(erro, eventoId);
    } finally {
      emAndamento.delete(eventoId);
    }
  }

  async function buscar(): Promise<void> {
    const lugares = EVENTOS_SIMULTANEOS - emAndamento.size;
    if (lugares === 0) return;
    const { rows } = await pool.query<{ eventoId: string }>(
      `SELECT i.evento_id AS "eventoId" FROM cobrancas c JOIN ingressos i ON i.id = c.ingresso_id
       WHERE c.processada_em IS NULL AND c.responder_em <= now() AND i.evento_id <> ALL($1::text[])
       GROUP BY i.evento_id ORDER BY i.evento_id = ANY($2::text[]), min(c.responder_em) LIMIT $3`,
      [[...emAndamento.keys()], [...adiados], lugares],
    );
    if (parado) return;
    for (const { eventoId } of rows) emAndamento.set(eventoId, liquidar(eventoId));
  }

  function rodar(): void {
    busca = buscar()
      .catch((erro) => aoFalhar(erro))
      .then(() => {
        // Só agenda a próxima depois que esta termina.
        if (!parado) espera = setTimeout(rodar, INTERVALO_MS);
      });
  }

  return {
    iniciar: rodar,
    /** Resolve quando nenhuma liquidação está em andamento: depois disso o pool pode ser fechado. */
    parar: async () => {
      parado = true;
      clearTimeout(espera);
      await busca;
      await Promise.all(emAndamento.values());
    },
  };
}
