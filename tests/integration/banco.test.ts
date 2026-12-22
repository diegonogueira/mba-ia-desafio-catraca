import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { migrar } from '../../src/db/migrar.ts';
import { semear } from '../../src/db/seed.ts';
import { emTransacao } from '../../src/db/tx.ts';
import { type BancoDeTeste, criarBancoDeTeste } from '../apoio/banco.ts';

let banco: BancoDeTeste;
before(async () => {
  banco = await criarBancoDeTeste();
});
after(() => banco.encerrar());

test('migrations rodam uma vez, mesmo com subidas simultâneas', async () => {
  await Promise.all([migrar(banco.pool), migrar(banco.pool), migrar(banco.pool)]);
  const { rows } = await banco.pool.query('SELECT count(*)::int AS n FROM migracoes WHERE nome = $1', [
    '001_contas.sql',
  ]);
  assert.equal(rows[0].n, 1);
});

test('F01-CA-04: a seed cria as três contas e roda de novo sem duplicar nem alterar', async () => {
  const contas = async () => (await banco.pool.query('SELECT * FROM usuarios ORDER BY email')).rows;
  await semear(banco.pool);
  const primeira = await contas();
  await semear(banco.pool);
  assert.deepEqual(await contas(), primeira);
  assert.deepEqual(
    primeira.map((u) => [u.email, u.papel]),
    [
      ['organizador.a@catraca.test', 'organizador'],
      ['organizador.b@catraca.test', 'organizador'],
      ['participante@catraca.test', 'participante'],
    ],
  );
});

test('emTransacao confirma no sucesso e desfaz no erro', async () => {
  await banco.pool.query('CREATE TABLE rascunho (n int)');
  assert.equal(
    await emTransacao(banco.pool, async (tx) => {
      await tx.query('INSERT INTO rascunho VALUES (1)');
      return 'ok';
    }),
    'ok',
  );
  await assert.rejects(
    emTransacao(banco.pool, async (tx) => {
      await tx.query('INSERT INTO rascunho VALUES (2)');
      throw new Error('desfaz');
    }),
    /desfaz/,
  );
  const { rows } = await banco.pool.query('SELECT n FROM rascunho');
  assert.deepEqual(rows, [{ n: 1 }]);
});
