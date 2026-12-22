import type { Db } from '../db/pool.ts';
import type { Evento } from '../eventos/repo.ts';
import { vagasDisponiveis } from '../ingressos/vagas.ts';

export type Painel = {
  confirmados: number;
  pendentes: number;
  checkins: number;
  vagas: number;
  receitaCentavos: number;
  estornados: number;
};
type Linha = Pick<Evento, 'status' | 'lotacao'> &
  Omit<Painel, 'vagas' | 'receitaCentavos'> & {
    /** Soma em `bigint`, que o `pg` devolve como texto. */
    receita: string;
  };

/**
 * Os seis números de R12, de uma consulta só. Estado e lotação também saem dela: com os de uma leitura anterior,
 * um cancelamento no meio mostraria estornados junto com vagas disponíveis.
 */
export async function calcularPainel(db: Db, eventoId: string): Promise<Painel> {
  const { rows } = await db.query<Linha>(
    `SELECT e.status, e.lotacao,
       count(*) FILTER (WHERE i.status = 'confirmed')::int AS confirmados,
       count(*) FILTER (WHERE i.status = 'pending')::int AS pendentes,
       count(*) FILTER (WHERE i.status = 'confirmed' AND i.checked_in_at IS NOT NULL)::int AS checkins,
       count(*) FILTER (WHERE i.status = 'refunded')::int AS estornados,
       coalesce(sum(i.preco_pago_centavos) FILTER (WHERE i.status = 'confirmed'), 0) AS receita
     FROM eventos e LEFT JOIN ingressos i ON i.evento_id = e.id
     WHERE e.id = $1 GROUP BY e.id`,
    [eventoId],
  );
  const linha = rows[0];
  if (!linha) throw new Error(`painel de evento inexistente: ${eventoId}`);
  const { confirmados, pendentes, checkins, estornados } = linha;
  return {
    confirmados,
    pendentes,
    checkins,
    vagas: vagasDisponiveis(linha, confirmados + pendentes),
    receitaCentavos: Number(linha.receita),
    estornados,
  };
}
