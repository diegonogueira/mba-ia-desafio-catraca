import pg from 'pg';

/** Pool ou conexão de transação: o que os repositórios precisam para consultar. */
export type Db = pg.Pool | pg.PoolClient;

export function criarPool(url: string): pg.Pool {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  // Sem este ouvinte, a queda de uma conexão ociosa derrubaria o processo.
  pool.on('error', (erro) => console.error('conexão ociosa com o banco caiu:', erro.message));
  return pool;
}
