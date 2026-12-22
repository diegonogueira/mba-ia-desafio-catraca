import type pg from 'pg';
import { emTransacao } from '../db/tx.ts';
import { type Evento, travarEventoDoDono } from '../eventos/repo.ts';

export function podeCancelar(evento: Evento): boolean {
  return evento.status === 'publicado';
}

/** Evento e ingressos mudam juntos, sob a trava do evento. A marca de check-in fica no ingresso estornado. */
export function cancelarEvento(
  pool: pg.Pool,
  eventoId: string,
  organizadorId: string,
): Promise<'cancelado' | 'nao_encontrado' | 'nao_publicado'> {
  return emTransacao(pool, async (tx) => {
    const evento = await travarEventoDoDono(tx, eventoId, organizadorId);
    if (!evento) return 'nao_encontrado';
    if (!podeCancelar(evento)) return 'nao_publicado';
    await tx.query(`UPDATE eventos SET status = 'cancelado' WHERE id = $1`, [eventoId]);
    await tx.query(
      `UPDATE ingressos SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END
       WHERE evento_id = $1 AND status IN ('confirmed', 'pending')`,
      [eventoId],
    );
    return 'cancelado';
  });
}
