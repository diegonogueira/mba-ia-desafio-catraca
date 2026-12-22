import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { emTransacao } from '../../src/db/tx.ts';
import { travarEvento } from '../../src/eventos/repo.ts';
import { comprarIngresso } from '../../src/ingressos/servico.ts';
import { liquidarEvento } from '../../src/pagamento/liquidacao.ts';
import { type AppDeTeste, abrir, entrar, enviar, iniciarApp, SEED } from '../apoio/app.ts';
import { esperarFilaDaTrava } from '../apoio/banco.ts';
import { camposEvento, criarPublicado, criarRascunho } from '../apoio/eventos.ts';
import {
  APROVADO,
  APROVADO_LENTO,
  comprar,
  criarParticipante,
  ingressosDo,
  RECUSADO,
  RECUSADO_LENTO,
  responderGateway,
  vencerCobrancas,
} from '../apoio/ingressos.ts';

let t: AppDeTeste;
let a: string;
let b: string;
let participante: string;
before(async () => {
  t = await iniciarApp();
  [a, b, participante] = await Promise.all([
    entrar(t.app, SEED.organizadorA),
    entrar(t.app, SEED.organizadorB),
    entrar(t.app, SEED.participante),
  ]);
});
after(() => t.encerrar());

const gestao = (id: string) => `/organizador/eventos/${id}`;
const cancelar = (id: string, cookie = a) => enviar(t.app, `${gestao(id)}/cancelar`, {}, cookie);
const liquidar = (id: string) => liquidarEvento(t.pool, id, (erro) => assert.fail(String(erro)));
const status = async (id: string) => (await ingressosDo(t.pool, id)).map((i) => i.status);

async function linha(id: string) {
  return (await t.pool.query('SELECT * FROM eventos WHERE id = $1', [id])).rows[0];
}

/** Dispara as operações com o evento travado, cada uma só depois de a anterior entrar na fila, e solta a trava. */
async function emFila<T>(id: string, ...operacoes: (() => Promise<T>)[]): Promise<T[]> {
  const respostas: Promise<T>[] = [];
  await emTransacao(t.pool, async (tx) => {
    await travarEvento(tx, id);
    for (const operacao of operacoes) {
      respostas.push(operacao());
      await esperarFilaDaTrava(t.pool, respostas.length);
    }
  });
  return Promise.all(respostas);
}

test('F04-CA-02, F04-CA-03, X-F03-F04-01: estorna confirmados, cancela pendentes, e a cobrança tardia não muda nada', async () => {
  const id = await criarPublicado(t.app, a, { lotacao: '10' });
  const outro = await criarPublicado(t.app, a);
  const comprador = await criarParticipante(t.app);
  for (const cartao of [APROVADO, APROVADO, RECUSADO]) await comprar(t.app, id, comprador, cartao);
  await responderGateway(t.pool, id);
  await t.pool.query(
    `UPDATE ingressos SET checked_in_at = now()
     WHERE id = (SELECT id FROM ingressos WHERE evento_id = $1 ORDER BY criado_em LIMIT 1)`,
    [id],
  );
  for (const cartao of [APROVADO_LENTO, RECUSADO_LENTO]) await comprar(t.app, id, comprador, cartao);
  await comprarIngresso(t.pool, {
    eventoId: id,
    participanteId: null,
    email: 'comprador@parceiro.test',
    cartao: APROVADO,
    canal: 'api',
  });
  await comprar(t.app, outro, participante);
  const antes = await ingressosDo(t.pool, id);
  assert.deepEqual(
    antes.map((i) => i.status),
    ['confirmed', 'confirmed', 'declined', 'pending', 'pending', 'pending'],
  );

  const resposta = await cancelar(id);
  assert.equal(resposta.statusCode, 302);
  assert.equal(resposta.headers.location, gestao(id));
  assert.equal((await linha(id)).status, 'cancelado');
  const finais = ['refunded', 'refunded', 'declined', 'cancelled', 'cancelled', 'cancelled'];
  const depois = await ingressosDo(t.pool, id);
  assert.deepEqual(
    depois,
    antes.map((i, n) => ({ ...i, status: finais[n] })),
    'só o status muda, e a marca de check-in fica',
  );
  assert.ok(depois[0].checked_in_at);
  assert.deepEqual(await status(outro), ['pending'], 'ingresso de outro evento não muda');

  const meus = (await abrir(t.app, '/meus-ingressos', comprador)).body;
  for (const [rotulo, vezes] of [
    ['estornado', 2],
    ['recusado', 1],
    ['cancelado', 2],
    ['pendente', 0],
    ['confirmado', 0],
  ] as const)
    assert.equal(meus.split(`>${rotulo}<`).length - 1, vezes, rotulo);

  await responderGateway(t.pool, id);
  const tardias = await ingressosDo(t.pool, id);
  assert.deepEqual(
    tardias.map((i) => i.status),
    finais,
  );
  assert.ok(tardias.every((i) => i.processada_em));
});

test('F04-CA-01: rascunho não é cancelado e continua podendo ser publicado', async () => {
  const id = await criarRascunho(t.app, a);
  assert.doesNotMatch((await abrir(t.app, gestao(id), a)).body, /\/cancelar"|Evento cancelado/);
  const resposta = await cancelar(id);
  assert.equal(resposta.statusCode, 409);
  assert.match(resposta.body, /Só um evento publicado pode ser cancelado/);
  assert.match(resposta.body, /Estado: Rascunho/);
  assert.equal((await linha(id)).status, 'rascunho');
  assert.equal((await enviar(t.app, `${gestao(id)}/publicar`, {}, a)).statusCode, 302);
});

test('F04-CA-01, F04-CA-04, X-F02-F04-01: cancelado sai da vitrine e não é editado, republicado nem cancelado de novo', async () => {
  const id = await criarPublicado(t.app, a, { nome: 'Desmarcado' });
  const publicado = (await abrir(t.app, gestao(id), a)).body;
  assert.match(publicado, /<details>.*action="\/organizador\/eventos\/evt_\w+\/cancelar".*<\/details>/s);
  assert.doesNotMatch(publicado, /Evento cancelado/);
  assert.equal((await cancelar(id)).statusCode, 302);

  const antes = await linha(id);
  const pagina = (await abrir(t.app, gestao(id), a)).body;
  assert.match(pagina, /<p class="aviso">Evento cancelado<\/p>/);
  assert.doesNotMatch(pagina, /\/(editar|publicar|cancelar)"|name="lotacao"|<details/);
  for (const [acao, campos] of [
    ['editar', camposEvento({ nome: 'Outro' })],
    ['publicar', {}],
    ['cancelar', {}],
  ] as const)
    assert.equal((await enviar(t.app, `${gestao(id)}/${acao}`, campos, a)).statusCode, 409, acao);
  assert.deepEqual(await linha(id), antes);

  assert.doesNotMatch((await abrir(t.app, '/')).body, /Desmarcado/);
  assert.equal((await abrir(t.app, `/eventos/${id}`)).statusCode, 404);
  assert.equal((await comprar(t.app, id, participante)).statusCode, 404);
  assert.deepEqual(await status(id), []);
});

test('X-F01-F04-01: organizador B, participante e visitante não cancelam evento de A', async () => {
  const id = await criarPublicado(t.app, a, { nome: 'Alheio' });
  await comprar(t.app, id, participante);
  const respostas = [await cancelar(id, b), await cancelar(id, participante), await cancelar(id, '')];
  assert.deepEqual(
    respostas.map((r) => r.statusCode),
    [404, 403, 302],
  );
  assert.equal(respostas[2]?.headers.location, '/entrar');
  for (const { body } of respostas) assert.doesNotMatch(body, /Alheio/);
  assert.equal((await linha(id)).status, 'publicado');
  assert.deepEqual(await status(id), ['pending']);
  assert.equal((await cancelar('evt_%00')).statusCode, 404);
});

test('falha ao mudar os ingressos desfaz o cancelamento do evento', async () => {
  const id = await criarPublicado(t.app, a);
  await comprar(t.app, id, participante);
  await t.pool.query(`
    CREATE FUNCTION quebrar() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'quebrou'; END $$;
    CREATE TRIGGER quebrar BEFORE UPDATE ON ingressos FOR EACH ROW WHEN (OLD.evento_id = '${id}')
    EXECUTE FUNCTION quebrar();`);
  try {
    assert.equal((await cancelar(id)).statusCode, 500);
    assert.equal((await linha(id)).status, 'publicado');
    assert.deepEqual(await status(id), ['pending']);
  } finally {
    await t.pool.query('DROP FUNCTION quebrar CASCADE');
  }
  assert.equal((await cancelar(id)).statusCode, 302);
});

test('compra e cancelamento na fila da mesma trava: vale a ordem de chegada', async () => {
  const comprado = await criarPublicado(t.app, a);
  const primeiro = await emFila(
    comprado,
    () => comprar(t.app, comprado, participante),
    () => cancelar(comprado),
  );
  assert.deepEqual(
    primeiro.map((r) => r.statusCode),
    [302, 302],
  );
  assert.deepEqual(await status(comprado), ['cancelled']);

  const cancelado = await criarPublicado(t.app, a);
  const segundo = await emFila(
    cancelado,
    () => cancelar(cancelado),
    () => comprar(t.app, cancelado, participante),
  );
  assert.deepEqual(
    segundo.map((r) => r.statusCode),
    [302, 404],
  );
  assert.deepEqual(await status(cancelado), []);
});

test('liquidação e cancelamento na fila da mesma trava: confirmado antes é estornado, depois fica cancelado', async () => {
  for (const [ordem, esperado] of [
    ['liquidar', 'refunded'],
    ['cancelar', 'cancelled'],
  ] as const) {
    const id = await criarPublicado(t.app, a);
    await comprar(t.app, id, participante);
    await vencerCobrancas(t.pool, id);
    const operacoes: (() => Promise<unknown>)[] = [() => liquidar(id), () => cancelar(id)];
    await emFila(id, ...(ordem === 'liquidar' ? operacoes : operacoes.reverse()));
    assert.deepEqual(await status(id), [esperado], ordem);
    assert.ok((await ingressosDo(t.pool, id))[0].processada_em);
  }
});

test('edição e publicação que chegam depois do cancelamento são recusadas', async () => {
  for (const [acao, campos] of [
    ['editar', camposEvento({ nome: 'Tarde demais' })],
    ['publicar', {}],
  ] as const) {
    const id = await criarPublicado(t.app, a);
    const respostas = await emFila(
      id,
      () => cancelar(id),
      () => enviar(t.app, `${gestao(id)}/${acao}`, campos, a),
    );
    assert.deepEqual(
      respostas.map((r) => r.statusCode),
      [302, 409],
      acao,
    );
    const evento = await linha(id);
    assert.equal(evento.status, 'cancelado');
    assert.equal(evento.nome, 'Show');
  }
});

test('compras, liquidações, edição, publicação e cancelamentos juntos não deixam ingresso ativo em evento cancelado', async () => {
  await Promise.all(
    Array.from({ length: 10 }, async () => {
      const id = await criarPublicado(t.app, a, { lotacao: '20' });
      for (const cartao of [APROVADO, RECUSADO, APROVADO]) await comprar(t.app, id, participante, cartao);
      await vencerCobrancas(t.pool, id);
      const compras = () => Array.from({ length: 4 }, () => comprar(t.app, id, participante));
      const [antes, cancelamentos, depois] = await Promise.all([
        Promise.all(compras()),
        Promise.all([cancelar(id), cancelar(id)]),
        Promise.all(compras()),
        liquidar(id),
        enviar(t.app, `${gestao(id)}/editar`, camposEvento({ lotacao: '20' }), a),
        enviar(t.app, `${gestao(id)}/publicar`, {}, a),
      ]);
      assert.deepEqual(cancelamentos.map((r) => r.statusCode).sort(), [302, 409]);
      const respostas = [...antes, ...depois].map((r) => r.statusCode);
      for (const codigo of respostas) assert.ok([302, 404].includes(codigo), String(codigo));

      assert.equal((await linha(id)).status, 'cancelado');
      const finais = await status(id);
      assert.equal(finais.length, 3 + respostas.filter((codigo) => codigo === 302).length);
      for (const s of finais) assert.ok(['refunded', 'cancelled', 'declined'].includes(s), s);
      await responderGateway(t.pool, id);
      assert.deepEqual(await status(id), finais);
    }),
  );
});
