import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { buildApp } from '../../src/app.ts';
import { emTransacao } from '../../src/db/tx.ts';
import { travarEvento } from '../../src/eventos/repo.ts';
import { criarLiquidador, liquidarEvento } from '../../src/pagamento/liquidacao.ts';
import { type AppDeTeste, entrar, iniciarApp, SEED } from '../apoio/app.ts';
import { esperarAte } from '../apoio/banco.ts';
import { criarPublicado } from '../apoio/eventos.ts';
import {
  APROVADO,
  APROVADO_LENTO,
  comprar,
  ingressosDo,
  RECUSADO,
  responderGateway,
  vencerCobrancas,
} from '../apoio/ingressos.ts';

let t: AppDeTeste;
let organizador: string;
let participante: string;
before(async () => {
  t = await iniciarApp();
  [organizador, participante] = await Promise.all([entrar(t.app, SEED.organizadorA), entrar(t.app, SEED.participante)]);
});
after(() => t.encerrar());

const status = async (id: string) => (await ingressosDo(t.pool, id)).map((i) => i.status);
const esperarStatus = (id: string, esperado: string[]) =>
  esperarAte(async () => String(await status(id)) === String(esperado), `${id} não chegou a ${esperado}`);

/** Evento com uma compra por cartão, todas já vencidas. */
async function eventoComVencidas(...cartoes: string[]): Promise<string> {
  const id = await criarPublicado(t.app, organizador, { lotacao: String(cartoes.length) });
  for (const cartao of cartoes) await comprar(t.app, id, participante, cartao);
  await vencerCobrancas(t.pool, id);
  return id;
}

test('F03-CA-07: cobrança feita antes de o app parar é liquidada depois que ele volta', async () => {
  const id = await criarPublicado(t.app, organizador);
  const primeiro = await buildApp({ pool: t.pool, poolLiquidacao: t.pool });
  await primeiro.ready();
  await comprar(primeiro, id, participante, APROVADO_LENTO);
  await primeiro.close();
  await vencerCobrancas(t.pool, id);
  assert.deepEqual(await status(id), ['pending'], 'app fechado não liquida');

  const segundo = await buildApp({ pool: t.pool, poolLiquidacao: t.pool });
  await segundo.ready();
  try {
    await esperarStatus(id, ['confirmed']);
  } finally {
    await segundo.close();
  }
});

test('o app liquida sozinho, no atraso da cobrança', async () => {
  const id = await criarPublicado(t.app, organizador);
  const app = await buildApp({ pool: t.pool, poolLiquidacao: t.pool });
  await app.ready();
  process.env.GATEWAY_ESCALA_ATRASO = '0.05';
  try {
    await comprar(app, id, participante, APROVADO);
    await comprar(app, id, participante, RECUSADO);
    await esperarStatus(id, ['confirmed', 'declined']);
  } finally {
    delete process.env.GATEWAY_ESCALA_ATRASO;
    await app.close();
  }
  for (const i of await ingressosDo(t.pool, id))
    assert.ok(i.processada_em >= i.responder_em, 'liquidada antes da hora');
});

test('F03-CA-02: liquidações simultâneas do mesmo evento aplicam cada resposta uma vez', async () => {
  const id = await eventoComVencidas(APROVADO, RECUSADO, APROVADO, RECUSADO);
  const falhar = (erro: unknown) => assert.fail(String(erro));
  await Promise.all(Array.from({ length: 4 }, () => liquidarEvento(t.pool, id, falhar)));
  assert.deepEqual(await status(id), ['confirmed', 'declined', 'confirmed', 'declined']);
  const antes = await ingressosDo(t.pool, id);
  await liquidarEvento(t.pool, id, falhar);
  assert.deepEqual(await ingressosDo(t.pool, id), antes);
});

test('ingresso que já não está pendente não muda, e a cobrança é dada como processada', async () => {
  const id = await eventoComVencidas(APROVADO);
  await t.pool.query(`UPDATE ingressos SET status = 'cancelled' WHERE evento_id = $1`, [id]);
  await responderGateway(t.pool, id);
  const [ingresso] = await ingressosDo(t.pool, id);
  assert.equal(ingresso.status, 'cancelled');
  assert.ok(ingresso.processada_em);
});

test('erro em uma cobrança não impede as outras, e ela é tentada de novo', async () => {
  const id = await eventoComVencidas(APROVADO, RECUSADO);
  const [quebrado] = await ingressosDo(t.pool, id);
  await t.pool.query(`
    CREATE FUNCTION quebrar() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'quebrou'; END $$;
    CREATE TRIGGER quebrar BEFORE UPDATE ON ingressos FOR EACH ROW WHEN (OLD.id = '${quebrado.id}')
    EXECUTE FUNCTION quebrar();`);
  const erros: string[] = [];
  const liquidador = criarLiquidador(t.pool, (erro) => erros.push((erro as Error).message));
  liquidador.iniciar();
  try {
    await esperarStatus(id, ['pending', 'declined']);
    await esperarAte(async () => erros.length >= 2, 'a cobrança com erro não foi tentada de novo');
    assert.deepEqual([...new Set(erros)], ['quebrou']);
    assert.equal((await ingressosDo(t.pool, id))[0].processada_em, null);
    await t.pool.query('DROP FUNCTION quebrar CASCADE');
    await esperarStatus(id, ['confirmed', 'declined']);
  } finally {
    await liquidador.parar();
  }
});

test('eventos travados não atrasam a liquidação dos demais', async () => {
  const travados = [await eventoComVencidas(APROVADO), await eventoComVencidas(APROVADO)];
  const livre = await eventoComVencidas(APROVADO);
  const liquidador = criarLiquidador(t.pool, () => {});
  try {
    await emTransacao(t.pool, async (tx) => {
      for (const id of travados) await travarEvento(tx, id);
      liquidador.iniciar();
      const inicio = Date.now();
      await esperarStatus(livre, ['confirmed']);
      assert.ok(Date.now() - inicio < 900, 'esperou a trava de outro evento');
      for (const id of travados) assert.deepEqual(await status(id), ['pending']);
    });
    for (const id of travados) await esperarStatus(id, ['confirmed']);
  } finally {
    await liquidador.parar();
  }
});
