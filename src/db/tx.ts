import type pg from 'pg';

/** Confirma se `fn` terminar; desfaz tudo e propaga o erro se ela lançar. */
export async function emTransacao<T>(pool: pg.Pool, fn: (tx: pg.PoolClient) => Promise<T>): Promise<T> {
  const tx = await pool.connect();
  let descartar = false;
  try {
    await tx.query('BEGIN');
    const resultado = await fn(tx);
    await tx.query('COMMIT');
    return resultado;
  } catch (erro) {
    await tx.query('ROLLBACK').catch(() => {
      descartar = true;
    });
    throw erro;
  } finally {
    tx.release(descartar);
  }
}
