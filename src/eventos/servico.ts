import type pg from 'pg';
import { emTransacao } from '../db/tx.ts';
import { vagasOcupadas } from '../ingressos/vagas.ts';
import { type Evento, travarEventoDoDono } from './repo.ts';
import type { DadosEvento } from './validacao.ts';

export function podeEditar(evento: Evento): boolean {
  return evento.status !== 'cancelado';
}

export function podePublicar(evento: Evento): boolean {
  return evento.status === 'rascunho';
}

export function editarEvento(
  pool: pg.Pool,
  id: string,
  organizadorId: string,
  dados: DadosEvento,
): Promise<'editado' | 'nao_encontrado' | 'cancelado' | 'lotacao_insuficiente'> {
  return emTransacao(pool, async (tx) => {
    const evento = await travarEventoDoDono(tx, id, organizadorId);
    if (!evento) return 'nao_encontrado';
    if (!podeEditar(evento)) return 'cancelado';
    if (dados.lotacao < (await vagasOcupadas(tx, id))) return 'lotacao_insuficiente';
    await tx.query(
      'UPDATE eventos SET nome = $2, inicio = $3, local = $4, lotacao = $5, preco_centavos = $6 WHERE id = $1',
      [id, dados.nome, dados.inicio, dados.local, dados.lotacao, dados.precoCentavos],
    );
    return 'editado';
  });
}

export function publicarEvento(
  pool: pg.Pool,
  id: string,
  organizadorId: string,
): Promise<'publicado' | 'nao_encontrado' | 'ja_publicado' | 'cancelado'> {
  return emTransacao(pool, async (tx) => {
    const evento = await travarEventoDoDono(tx, id, organizadorId);
    if (!evento) return 'nao_encontrado';
    if (!podePublicar(evento)) return evento.status === 'cancelado' ? 'cancelado' : 'ja_publicado';
    await tx.query(`UPDATE eventos SET status = 'publicado' WHERE id = $1`, [id]);
    return 'publicado';
  });
}
