import type pg from 'pg';
import { emTransacao } from '../db/tx.ts';
import { travarEventoDoDono } from '../eventos/repo.ts';
import { buscarPorCodigo } from '../ingressos/repo.ts';

export type MensagemCheckin =
  | 'Ingresso inválido para este evento'
  | 'Evento cancelado'
  | 'Ingresso não confirmado'
  | 'Ingresso já utilizado'
  | 'Entrada liberada';

/** Aplica R10, na ordem do brief. Null se o evento não for do organizador. `codigo` é o texto digitado. */
export function fazerCheckin(
  pool: pg.Pool,
  eventoId: string,
  organizadorId: string,
  codigo: string,
): Promise<MensagemCheckin | null> {
  return emTransacao(pool, async (tx) => {
    // Ingresso só é lido com a trava: liquidação, cancelamento e outro check-in esperam esta decisão.
    const evento = await travarEventoDoDono(tx, eventoId, organizadorId);
    if (!evento) return null;
    const ingresso = await buscarPorCodigo(tx, evento.id, codigo.trim().toUpperCase());
    if (!ingresso) return 'Ingresso inválido para este evento';
    if (evento.status === 'cancelado') return 'Evento cancelado';
    if (ingresso.status !== 'confirmed') return 'Ingresso não confirmado';
    if (ingresso.checkedInAt) return 'Ingresso já utilizado';
    await tx.query('UPDATE ingressos SET checked_in_at = clock_timestamp() WHERE id = $1', [ingresso.id]);
    return 'Entrada liberada';
  });
}
