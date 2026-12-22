import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { InjectOptions } from 'fastify';
import { buildApp } from '../../src/app.ts';
import { type AppDeTeste, abrir, entrar, enviar, iniciarApp, SEED } from '../apoio/app.ts';
import { camposEvento, criarPublicado, criarRascunho } from '../apoio/eventos.ts';
import {
  APROVADO,
  APROVADO_LENTO,
  comprar as comprarNaVitrine,
  ingressosDo,
  RECUSADO_LENTO,
  responderGateway,
} from '../apoio/ingressos.ts';

const CHAVE = process.env.PARTNER_API_KEY ?? '';
const INEXISTENTE = 'evt_0000000000';
const JSON_TIPO = { 'content-type': 'application/json' };

let t: AppDeTeste;
let endereco: string;
let organizador: string;
let participante: string;
before(async () => {
  t = await iniciarApp();
  endereco = await t.app.listen({ host: '127.0.0.1', port: 0 });
  [organizador, participante] = await Promise.all([entrar(t.app, SEED.organizadorA), entrar(t.app, SEED.participante)]);
});
after(() => t.encerrar());

/** Resposta da API como `[status, corpo]`. Todo corpo precisa ser JSON. */
async function api(
  method: InjectOptions['method'],
  rota: string,
  { payload, headers = {} }: Pick<InjectOptions, 'payload' | 'headers'> = {},
) {
  const url = `/api/partner${rota}`;
  const resposta = await t.app.inject({ method, url, headers: { 'x-api-key': CHAVE, ...headers }, payload });
  assert.match(String(resposta.headers['content-type']), /^application\/json/, `${method} ${rota}`);
  return [resposta.statusCode, resposta.json()] as const;
}
const comprar = (eventoId: string, cardNumber: unknown = APROVADO, buyerEmail: unknown = 'cliente@example.com') =>
  api('POST', `/events/${eventoId}/purchases`, { payload: { buyerEmail, cardNumber } });
const consultar = (id: string) => api('GET', `/tickets/${id}`);
async function anunciado(id: string) {
  const [status, eventos] = await api('GET', '/events');
  assert.equal(status, 200);
  return eventos.find((e: { id: string }) => e.id === id);
}

test('F05-CA-01, X-F02-F05-01: evento só é listado depois de publicado, com os dados cadastrados', async () => {
  const campos = { nome: 'Show', inicio: '2099-12-31T21:30', lotacao: '2', preco: '100,00' };
  const id = await criarRascunho(t.app, organizador, campos);
  assert.equal(await anunciado(id), undefined);
  await enviar(t.app, `/organizador/eventos/${id}/publicar`, {}, organizador);
  assert.deepEqual(await anunciado(id), {
    id,
    name: 'Show',
    startsAt: '2099-12-31T21:30:00-03:00',
    priceCents: 10_000,
    availableSeats: 2,
  });
});

test('F05-CA-01: compra nasce pendente, com os campos do contrato, e é consultada até ser usada', async () => {
  const id = await criarPublicado(t.app, organizador);
  const payload = { buyerEmail: ' Cliente@Example.com ', cardNumber: APROVADO, status: 'confirmed', extra: 1 };
  const [status, compra] = await api('POST', `/events/${id}/purchases`, { payload });
  const [gravado] = await ingressosDo(t.pool, id);
  assert.equal(status, 202);
  assert.deepEqual(compra, { ticketId: gravado.ingresso_id, code: gravado.codigo, status: 'pending' });
  assert.equal(gravado.canal, 'api');
  assert.equal(gravado.participante_id, null);
  assert.equal(gravado.comprador_email, 'cliente@example.com');

  const esperado = { ticketId: compra.ticketId, code: compra.code, eventId: id, status: 'pending', checkedIn: false };
  assert.deepEqual(await consultar(compra.ticketId), [200, esperado]);
  await responderGateway(t.pool, id);
  assert.deepEqual(await consultar(compra.ticketId), [200, { ...esperado, status: 'confirmed' }]);
  await t.pool.query('UPDATE ingressos SET checked_in_at = now() WHERE id = $1', [compra.ticketId]);
  assert.deepEqual(await consultar(compra.ticketId), [200, { ...esperado, status: 'confirmed', checkedIn: true }]);
});

test('F05-CA-02: sem chave ou com chave errada, 401 antes de qualquer outra verificação', async () => {
  const pedidos = [
    ['GET', '/events'],
    ['GET', '/tickets/tkt_0000000000'],
    ['GET', '/tickets/%ZZ'],
    ['POST', `/events/${INEXISTENTE}/purchases`],
    ['DELETE', '/events'],
    ['POST', '/nada'],
    ['GET', ''],
  ] as const;
  for (const [metodo, rota] of pedidos) {
    for (const chave of ['', 'errada', `${CHAVE}x`]) {
      const headers = { ...JSON_TIPO, 'x-api-key': chave, cookie: organizador, origin: 'https://outro.test' };
      const payload = metodo === 'POST' ? '{quebrado' : undefined;
      assert.deepEqual(await api(metodo, rota, { headers, payload }), [401, { error: 'unauthorized' }], rota);
    }
  }
  const semCabecalho = await t.app.inject({ method: 'GET', url: '/api/partner/events' });
  assert.equal(semCabecalho.statusCode, 401);
  assert.deepEqual(semCabecalho.json(), { error: 'unauthorized' });
});

test('a chave é configurável e obrigatória para o app subir', async () => {
  await assert.rejects(buildApp({ pool: t.pool, chaveParceiro: '' }), /PARTNER_API_KEY/);
  const app = await buildApp({ pool: t.pool, chaveParceiro: 'outra' });
  try {
    for (const [chave, status] of [
      ['outra', 200],
      [CHAVE, 401],
    ] as const) {
      const resposta = await app.inject({ url: '/api/partner/events', headers: { 'x-api-key': chave } });
      assert.equal(resposta.statusCode, status);
    }
  } finally {
    await app.close();
  }
});

test('com a chave, rota ou método desconhecido responde 404 em JSON, e a origem não importa', async () => {
  const headers = { ...JSON_TIPO, origin: 'https://outro.test' };
  for (const [metodo, rota] of [
    ['GET', ''],
    ['GET', '/nada'],
    ['POST', '/nada'],
    ['DELETE', '/events'],
  ] as const) {
    const payload = metodo === 'POST' ? '{quebrado' : undefined;
    assert.deepEqual(await api(metodo, rota, { headers, payload }), [404, { error: 'not_found' }], `${metodo} ${rota}`);
  }
  const id = await criarPublicado(t.app, organizador);
  const payload = JSON.stringify({ buyerEmail: 'a@example.com', cardNumber: APROVADO });
  assert.equal((await api('POST', `/events/${id}/purchases`, { headers, payload }))[0], 202);
});

test('F05-CA-03: corpo inválido é 422 mesmo em evento inexistente, e nada é gravado', async () => {
  const valido = { buyerEmail: 'a@example.com', cardNumber: APROVADO };
  const publicado = await criarPublicado(t.app, organizador);
  const corpos: [string, Record<string, string>, string | undefined][] = [
    ['JSON quebrado', JSON_TIPO, '{"buyerEmail":'],
    ['vazio com tipo', JSON_TIPO, ''],
    ['sem corpo', {}, undefined],
    ['null', JSON_TIPO, 'null'],
    ['lista', JSON_TIPO, JSON.stringify([valido])],
    ['texto', JSON_TIPO, '"abc"'],
    ['sem content-type', {}, JSON.stringify(valido)],
    ['text/plain', { 'content-type': 'text/plain' }, JSON.stringify(valido)],
    ['XML', { 'content-type': 'application/xml' }, '<a/>'],
    ['content-type mal formado', { 'content-type': 'json' }, JSON.stringify(valido)],
    ['formulário', { 'content-type': 'application/x-www-form-urlencoded' }, new URLSearchParams(valido).toString()],
    ['grande demais', JSON_TIPO, JSON.stringify({ ...valido, extra: 'x'.repeat(1024 * 1024) })],
    ...[
      {},
      { buyerEmail: valido.buyerEmail },
      { cardNumber: APROVADO },
      { ...valido, buyerEmail: 'x' },
      { ...valido, buyerEmail: ['a@example.com'] },
      { ...valido, cardNumber: '123' },
      { ...valido, cardNumber: `${APROVADO}1` },
      { ...valido, cardNumber: Number(APROVADO) },
      { ...valido, cardNumber: null },
    ].map((c): [string, Record<string, string>, string] => [JSON.stringify(c), JSON_TIPO, JSON.stringify(c)]),
  ];
  for (const id of [INEXISTENTE, publicado, '%ZZ'])
    for (const [caso, headers, payload] of corpos) {
      const resposta = await api('POST', `/events/${id}/purchases`, { headers, payload });
      assert.deepEqual(resposta, [422, { error: 'invalid_request' }], caso);
    }
  assert.deepEqual(await ingressosDo(t.pool, publicado), []);
});

test('F05-CA-03: evento inexistente, rascunho ou cancelado é 404, assim como ingresso inexistente', async () => {
  const rascunho = await criarRascunho(t.app, organizador);
  const cancelado = await criarPublicado(t.app, organizador);
  await t.pool.query(`UPDATE eventos SET status = 'cancelado' WHERE id = $1`, [cancelado]);
  assert.equal(await anunciado(cancelado), undefined);

  const estranhos = ['x', 'a'.repeat(5_000), '%00', 'evt_00000000%00', '%ZZ', '%FF', '%', '%2F', '..%2f'];
  for (const id of [INEXISTENTE, rascunho, cancelado, ...estranhos])
    assert.deepEqual(await comprar(id), [404, { error: 'event_not_available' }], id.slice(0, 20));
  for (const id of ['tkt_0000000000', INEXISTENTE, ...estranhos])
    assert.deepEqual(await consultar(id), [404, { error: 'ticket_not_found' }], id.slice(0, 20));
  assert.deepEqual(await consultar('%ZZ?a=%ZZ'), [404, { error: 'ticket_not_found' }]);
});

test('X-F03-F05-01: a compra ocupa a vaga, lota o evento na vitrine, e a recusa devolve a vaga', async () => {
  const id = await criarPublicado(t.app, organizador, { lotacao: '2' });
  const [, lenta] = await comprar(id, RECUSADO_LENTO);
  assert.equal((await anunciado(id)).availableSeats, 1);
  assert.equal((await comprar(id, APROVADO_LENTO))[0], 202);
  assert.equal((await anunciado(id)).availableSeats, 0);
  assert.deepEqual(await comprar(id), [409, { error: 'sold_out' }]);
  assert.match((await abrir(t.app, `/eventos/${id}`)).body, /Ingressos esgotados/);

  await responderGateway(t.pool, id);
  assert.equal((await consultar(lenta.ticketId))[1].status, 'declined');
  assert.equal((await anunciado(id)).availableSeats, 1);
});

test('X-F03-F05-03: ingresso da vitrine é consultado com o mesmo código e status', async () => {
  const id = await criarPublicado(t.app, organizador);
  await comprarNaVitrine(t.app, id, participante);
  await responderGateway(t.pool, id);
  const [ingresso] = await ingressosDo(t.pool, id);
  assert.ok((await abrir(t.app, '/meus-ingressos', participante)).body.includes(ingresso.codigo));
  const esperado = { ticketId: ingresso.ingresso_id, code: ingresso.codigo, eventId: id };
  assert.deepEqual(await consultar(ingresso.ingresso_id), [
    200,
    { ...esperado, status: 'confirmed', checkedIn: false },
  ]);
});

test('a compra guarda o preço vigente', async () => {
  const id = await criarPublicado(t.app, organizador, { preco: '100,00' });
  await comprar(id);
  await enviar(t.app, `/organizador/eventos/${id}/editar`, camposEvento({ preco: '50,00' }), organizador);
  assert.equal((await anunciado(id)).priceCents, 5_000);
  await comprar(id);
  const precos = (await ingressosDo(t.pool, id)).map((i) => i.preco_pago_centavos);
  assert.deepEqual(precos, [10_000, 5_000]);
});

test('X-F03-F05-02: rajada de 30 compras por HTTP para 5 vagas, em 10 eventos, vende exatamente 5 em cada', async () => {
  const eventos = await Promise.all(
    Array.from({ length: 10 }, () => criarPublicado(t.app, organizador, { lotacao: '5' })),
  );
  const vendas = await Promise.all(
    eventos.map(async (id) => {
      const respostas = await Promise.all(
        Array.from({ length: 30 }, async (_, i) => {
          const resposta = await fetch(`${endereco}/api/partner/events/${id}/purchases`, {
            method: 'POST',
            headers: { ...JSON_TIPO, 'x-api-key': CHAVE },
            body: JSON.stringify({ buyerEmail: `carga${i}@example.com`, cardNumber: APROVADO }),
          });
          return `${resposta.status} ${Object.values((await resposta.json()) as object).at(-1)}`;
        }),
      );
      return { respostas: respostas.sort(), gravadas: (await ingressosDo(t.pool, id)).length };
    }),
  );
  const respostas = [...Array(5).fill('202 pending'), ...Array(25).fill('409 sold_out')];
  assert.deepEqual(vendas, Array(10).fill({ respostas, gravadas: 5 }));
});
