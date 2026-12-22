import type pg from 'pg';
import { gerarId, idValido } from '../db/ids.ts';
import type { Db } from '../db/pool.ts';
import type { DadosEvento } from './validacao.ts';

export type StatusEvento = 'rascunho' | 'publicado' | 'cancelado';
export type Evento = DadosEvento & { id: string; organizadorId: string; status: StatusEvento };

export const COLUNAS_EVENTO = `id, organizador_id AS "organizadorId", nome, inicio, local, lotacao,
  preco_centavos AS "precoCentavos", status`;

/** `id` vem da URL e pode ser qualquer texto. */
async function buscar(db: Db, id: string, resto = '', valores: string[] = []): Promise<Evento | null> {
  if (!idValido('evt', id)) return null;
  const { rows } = await db.query<Evento>(`SELECT ${COLUNAS_EVENTO} FROM eventos WHERE id = $1 ${resto}`, [id, ...valores]);
  return rows[0] ?? null;
}

/** Null tanto para evento inexistente quanto para evento de outro organizador. */
export function carregarEventoDoDono(db: Db, id: string, organizadorId: string): Promise<Evento | null> {
  return buscar(db, id, 'AND organizador_id = $2', [organizadorId]);
}

export function carregarPublicado(db: Db, id: string): Promise<Evento | null> {
  return buscar(db, id, `AND status = 'publicado'`);
}

/** Trava a linha até o fim da transação. É a primeira trava de toda operação sobre vagas, ingressos ou estado. */
export function travarEvento(tx: pg.PoolClient, id: string): Promise<Evento | null> {
  return buscar(tx, id, 'FOR UPDATE');
}

export function travarEventoDoDono(tx: pg.PoolClient, id: string, organizadorId: string): Promise<Evento | null> {
  return buscar(tx, id, 'AND organizador_id = $2 FOR UPDATE', [organizadorId]);
}

export async function listarPublicados(db: Db): Promise<Evento[]> {
  const { rows } = await db.query<Evento>(
    `SELECT ${COLUNAS_EVENTO} FROM eventos WHERE status = 'publicado' ORDER BY inicio, id`,
  );
  return rows;
}

export async function listarDoOrganizador(db: Db, organizadorId: string): Promise<Evento[]> {
  const { rows } = await db.query<Evento>(
    `SELECT ${COLUNAS_EVENTO} FROM eventos WHERE organizador_id = $1 ORDER BY inicio, id`,
    [organizadorId],
  );
  return rows;
}

/** Grava um rascunho e devolve o id. */
export async function criarEvento(db: Db, organizadorId: string, dados: DadosEvento): Promise<string> {
  const id = gerarId('evt');
  await db.query(
    `INSERT INTO eventos (id, organizador_id, nome, inicio, local, lotacao, preco_centavos)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, organizadorId, dados.nome, dados.inicio, dados.local, dados.lotacao, dados.precoCentavos],
  );
  return id;
}
