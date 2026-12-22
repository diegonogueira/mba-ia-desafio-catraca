import { randomBytes } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import pg from 'pg';
import { migrar } from '../../src/db/migrar.ts';
import { criarPool } from '../../src/db/pool.ts';

export type BancoDeTeste = { pool: pg.Pool; url: string; encerrar: () => Promise<void> };

async function comoAdmin(sql: string): Promise<void> {
  const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await cliente.connect();
  try {
    await cliente.query(sql);
  } finally {
    await cliente.end();
  }
}

/** Banco vazio e exclusivo de quem chama, com as migrations: arquivos de teste rodam em paralelo sem se ver. */
export async function criarBancoDeTeste(): Promise<BancoDeTeste> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL não definida: rode ./scripts/gates.sh');
  const nome = `teste_${randomBytes(6).toString('hex')}`;
  await comoAdmin(`CREATE DATABASE ${nome}`);
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `/${nome}`;
  const pool = criarPool(url.href);
  await migrar(pool);
  return {
    pool,
    url: url.href,
    encerrar: async () => {
      await pool.end();
      await comoAdmin(`DROP DATABASE ${nome} WITH (FORCE)`);
    },
  };
}

/** Só volta quando `quantas` conexões já estão paradas em uma trava. */
export async function esperarFilaDaTrava(pool: pg.Pool, quantas = 1): Promise<void> {
  await esperarAte(async () => {
    const { rows } = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    );
    return (rows[0]?.n ?? 0) >= quantas;
  }, 'ninguém esperou a trava');
}

export async function esperarAte(condicao: () => Promise<boolean>, falha: string): Promise<void> {
  const limite = Date.now() + 10_000;
  while (!(await condicao())) {
    if (Date.now() > limite) throw new Error(falha);
    await setTimeout(10);
  }
}
