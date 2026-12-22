import type { Db } from '../db/pool.ts';
import { COLUNAS_EVENTO, type Evento } from '../eventos/repo.ts';

const OCUPA_VAGA = `status IN ('pending', 'confirmed')`;

/** Para decidir algo com este número, chame com a linha do evento já travada. */
export async function vagasOcupadas(db: Db, eventoId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM ingressos WHERE evento_id = $1 AND ${OCUPA_VAGA}`,
    [eventoId],
  );
  return rows[0]?.n ?? 0;
}

/** Zero em evento cancelado. Nunca negativo, mesmo que os dois valores venham de leituras diferentes. */
export function vagasDisponiveis(evento: Pick<Evento, 'status' | 'lotacao'>, ocupadas: number): number {
  return evento.status === 'cancelado' ? 0 : Math.max(0, evento.lotacao - ocupadas);
}

export type EventoAVenda = Evento & { vagas: number };

/** Eventos publicados, inclusive os esgotados (`vagas` 0), por data de início. */
export async function listarAVenda(db: Db): Promise<EventoAVenda[]> {
  const { rows } = await db.query<Evento & { ocupadas: number }>(
    `SELECT ${COLUNAS_EVENTO},
       (SELECT count(*)::int FROM ingressos WHERE evento_id = eventos.id AND ${OCUPA_VAGA}) AS ocupadas
     FROM eventos WHERE status = 'publicado' ORDER BY inicio, id`,
  );
  return rows.map(({ ocupadas, ...evento }) => ({ ...evento, vagas: vagasDisponiveis(evento, ocupadas) }));
}
