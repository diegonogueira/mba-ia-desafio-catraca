import type pg from 'pg';
import { gerarId, idValido } from '../db/ids.ts';
import type { Db } from '../db/pool.ts';
import type { RespostaGateway } from '../pagamento/gateway.ts';
import { codigoValido, gerarCodigo } from './codigo.ts';

export type StatusIngresso = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';
export type Canal = 'vitrine' | 'api';
export type Ingresso = {
  id: string;
  codigo: string;
  eventoId: string;
  /** Null nas compras pela API. */
  participanteId: string | null;
  compradorEmail: string;
  canal: Canal;
  status: StatusIngresso;
  precoPagoCentavos: number;
  checkedInAt: Date | null;
};
export type NovoIngresso = Pick<
  Ingresso,
  'eventoId' | 'participanteId' | 'compradorEmail' | 'canal' | 'precoPagoCentavos'
>;

const COLUNAS = `i.id, i.codigo, i.evento_id AS "eventoId", i.participante_id AS "participanteId",
  i.comprador_email AS "compradorEmail", i.canal, i.status, i.preco_pago_centavos AS "precoPagoCentavos",
  i.checked_in_at AS "checkedInAt"`;

/** `id` pode ser qualquer texto. */
export async function buscarIngresso(db: Db, id: string): Promise<Ingresso | null> {
  if (!idValido('tkt', id)) return null;
  const { rows } = await db.query<Ingresso>(`SELECT ${COLUNAS} FROM ingressos i WHERE i.id = $1`, [id]);
  return rows[0] ?? null;
}

/** `codigo` pode ser qualquer texto, já em maiúsculas. Null também para código de outro evento. */
export async function buscarPorCodigo(db: Db, eventoId: string, codigo: string): Promise<Ingresso | null> {
  if (!codigoValido(codigo)) return null;
  const { rows } = await db.query<Ingresso>(
    `SELECT ${COLUNAS} FROM ingressos i WHERE i.codigo = $1 AND i.evento_id = $2`,
    [codigo, eventoId],
  );
  return rows[0] ?? null;
}

export type IngressoComEvento = Ingresso & { eventoNome: string; eventoInicio: Date };

/** Do mais recente para o mais antigo, seja qual for o estado do evento. */
export async function listarDoParticipante(db: Db, participanteId: string): Promise<IngressoComEvento[]> {
  const { rows } = await db.query<IngressoComEvento>(
    `SELECT ${COLUNAS}, e.nome AS "eventoNome", e.inicio AS "eventoInicio"
     FROM ingressos i JOIN eventos e ON e.id = i.evento_id
     WHERE i.participante_id = $1 ORDER BY i.criado_em DESC, i.id`,
    [participanteId],
  );
  return rows;
}

/** Grava um ingresso pendente. Código repetido é trocado por outro. */
export async function criarIngresso(tx: pg.PoolClient, novo: NovoIngresso, gerar = gerarCodigo): Promise<Ingresso> {
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const { rows } = await tx.query<Ingresso>(
      `INSERT INTO ingressos AS i (id, codigo, evento_id, participante_id, comprador_email, canal, preco_pago_centavos)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (codigo) DO NOTHING RETURNING ${COLUNAS}`,
      [
        gerarId('tkt'),
        gerar(),
        novo.eventoId,
        novo.participanteId,
        novo.compradorEmail,
        novo.canal,
        novo.precoPagoCentavos,
      ],
    );
    if (rows[0]) return rows[0];
  }
  throw new Error('não foi possível gerar um código de ingresso único');
}

/** O prazo conta de agora, não do início da transação: a compra pode ter esperado a trava do evento. */
export async function criarCobranca(
  tx: pg.PoolClient,
  ingressoId: string,
  cartao: string,
  { resultado, atrasoMs }: RespostaGateway,
): Promise<void> {
  await tx.query(
    `INSERT INTO cobrancas (ingresso_id, cartao_final, resultado, responder_em)
     VALUES ($1, $2, $3, clock_timestamp() + make_interval(secs => $4))`,
    [ingressoId, cartao.slice(-4), resultado, atrasoMs / 1000],
  );
}
