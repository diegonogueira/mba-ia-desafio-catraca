import { readdir, readFile } from 'node:fs/promises';
import type pg from 'pg';

const PASTA = new URL('./migrations/', import.meta.url);
const TRAVA = 8377;

/** Aplica em ordem, uma única vez, cada `NNN_nome.sql` ainda não registrado. */
export async function migrar(pool: pg.Pool): Promise<void> {
  const arquivos = (await readdir(PASTA)).filter((nome) => nome.endsWith('.sql')).sort();
  const conexao = await pool.connect();
  try {
    await conexao.query('SELECT pg_advisory_lock($1)', [TRAVA]);
    await conexao.query(
      'CREATE TABLE IF NOT EXISTS migracoes (nome text PRIMARY KEY, aplicada_em timestamptz NOT NULL DEFAULT now())',
    );
    const { rows } = await conexao.query<{ nome: string }>('SELECT nome FROM migracoes');
    const aplicadas = new Set(rows.map((linha) => linha.nome));
    for (const nome of arquivos) {
      if (aplicadas.has(nome)) continue;
      await conexao.query('BEGIN');
      await conexao.query(await readFile(new URL(nome, PASTA), 'utf8'));
      await conexao.query('INSERT INTO migracoes (nome) VALUES ($1)', [nome]);
      await conexao.query('COMMIT');
    }
  } finally {
    // Fechar a conexão libera a trava e desfaz uma migration interrompida.
    conexao.release(true);
  }
}
