import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { emTransacao } from '../../src/db/tx.ts';
import { travarEvento } from '../../src/eventos/repo.ts';
import { gerarCodigo } from '../../src/ingressos/codigo.ts';
import { buscarIngresso, buscarPorCodigo, criarIngresso } from '../../src/ingressos/repo.ts';
import { comprarIngresso } from '../../src/ingressos/servico.ts';
import { listarAVenda } from '../../src/ingressos/vagas.ts';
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
} from '../apoio/ingressos.ts';

let t: AppDeTeste;
let organizador: string;
let participante: string;
before(async () => {
  t = await iniciarApp();
  [organizador, participante] = await Promise.all([entrar(t.app, SEED.organizadorA), entrar(t.app, SEED.participante)]);
});
after(() => t.encerrar());

const pagina = async (url: string, cookie = '') => (await abrir(t.app, url, cookie)).body;
const editar = (id: string, mudancas: Record<string, string>) =>
  enviar(t.app, `/organizador/eventos/${id}/editar`, camposEvento(mudancas), organizador);
const status = async (id: string) => (await ingressosDo(t.pool, id)).map((i) => i.status);

test('F03-CA-01, F03-CA-05, X-F01-F03-01: compra nasce pendente, é confirmada e só o comprador a vê', async () => {
  const id = await criarPublicado(t.app, organizador, { nome: 'Show <i>' });
  const nova = await criarParticipante(t.app);
  assert.match(await pagina('/meus-ingressos', nova), /ainda não tem ingressos/);

  const resposta = await comprar(t.app, id, nova);
  assert.equal(resposta.statusCode, 302);
  assert.equal(resposta.headers.location, '/meus-ingressos');
  const [ingresso] = await ingressosDo(t.pool, id);
  assert.equal(ingresso.canal, 'vitrine');
  const antes = await pagina('/meus-ingressos', nova);
  for (const texto of ['Show &lt;i&gt;', 'pendente', ingresso.codigo]) assert.ok(antes.includes(texto), texto);

  await responderGateway(t.pool, id);
  assert.match(await pagina('/meus-ingressos', nova), /<td>confirmado<\/td>/);
  assert.ok(!(await pagina('/meus-ingressos', participante)).includes(ingresso.codigo));
});

test('F03-CA-02, F03-CA-03: pendente ocupa a vaga, a venda para, e a recusa devolve a vaga', async () => {
  const id = await criarPublicado(t.app, organizador, { nome: 'Vaga única', lotacao: '1' });
  assert.match(await pagina(`/eventos/${id}`), /Vagas disponíveis: 1/);
  assert.equal((await comprar(t.app, id, participante, RECUSADO_LENTO)).statusCode, 302);

  for (const cookie of ['', participante, organizador]) {
    const corpo = await pagina(`/eventos/${id}`, cookie);
    assert.match(corpo, /Ingressos esgotados/);
    assert.doesNotMatch(corpo, /name="cartao"/);
  }
  assert.match(await pagina('/'), /Vaga única[\s\S]*?Ingressos esgotados/);
  const tentativa = await comprar(t.app, id, participante);
  assert.equal(tentativa.statusCode, 409);
  assert.match(tentativa.body, /Ingressos esgotados/);

  await responderGateway(t.pool, id);
  assert.deepEqual(await status(id), ['declined']);
  assert.doesNotMatch(await pagina(`/eventos/${id}`), /Ingressos esgotados/);
  assert.equal((await comprar(t.app, id, participante)).statusCode, 302);
});

test('X-F01-F03-01: o que cada um vê no lugar da compra, e quem pode comprar', async () => {
  const id = await criarPublicado(t.app, organizador);
  assert.match(await pagina(`/eventos/${id}`), /<main>[\s\S]*href="\/entrar"/);
  assert.match(await pagina(`/eventos/${id}`, participante), /name="cartao"/);
  for (const cookie of ['', organizador]) assert.doesNotMatch(await pagina(`/eventos/${id}`, cookie), /name="cartao"/);

  const visitante = await comprar(t.app, id, '');
  assert.equal(visitante.statusCode, 302);
  assert.equal(visitante.headers.location, '/entrar');
  assert.equal((await comprar(t.app, id, organizador)).statusCode, 403);
  assert.equal((await abrir(t.app, '/meus-ingressos')).headers.location, '/entrar');
  assert.equal((await abrir(t.app, '/meus-ingressos', organizador)).statusCode, 403);
  assert.match(await pagina('/', participante), /href="\/meus-ingressos"/);
  assert.doesNotMatch(await pagina('/', organizador), /href="\/meus-ingressos"/);
  assert.deepEqual(await status(id), []);
});

test('F03-CA-06: cartão fora de 16 dígitos responde 422, sem criar ingresso nem devolver o número', async () => {
  const id = await criarPublicado(t.app, organizador);
  for (const cartao of ['', '123', '40000000000000001', '400000000000000a', '4000 0000 0000 0001']) {
    const resposta = await comprar(t.app, id, participante, cartao);
    assert.equal(resposta.statusCode, 422, cartao);
    assert.match(resposta.body, /16 dígitos do cartão, só com números/);
    if (cartao) assert.ok(!resposta.body.includes(cartao));
  }
  assert.equal((await enviar(t.app, `/eventos/${id}/comprar`, {}, participante)).statusCode, 422);
  assert.deepEqual(await status(id), []);
  assert.equal((await comprar(t.app, id, participante, ` ${APROVADO} `)).statusCode, 302);
  const [ingresso] = await ingressosDo(t.pool, id);
  assert.equal(ingresso.cartao_final, '0001');
  assert.ok(!JSON.stringify(ingresso).includes(APROVADO));
});

test('X-F02-F03-01: rascunho, cancelado e inexistente respondem 404 sem criar ingresso', async () => {
  const rascunho = await criarRascunho(t.app, organizador);
  const cancelado = await criarPublicado(t.app, organizador, { nome: 'Desmarcado' });
  await comprar(t.app, cancelado, participante);
  await t.pool.query(`UPDATE eventos SET status = 'cancelado' WHERE id = $1`, [cancelado]);
  for (const id of [rascunho, cancelado, 'evt_0000000000', '%00']) {
    assert.equal((await comprar(t.app, id, participante)).statusCode, 404, id);
  }
  const compra = { participanteId: null, email: 'x@y.test', cartao: APROVADO, canal: 'api' } as const;
  for (const eventoId of [rascunho, cancelado, 'x']) {
    assert.deepEqual(await comprarIngresso(t.pool, { ...compra, eventoId }), { tipo: 'indisponivel' });
  }
  assert.deepEqual(await status(rascunho), []);
  assert.deepEqual(await status(cancelado), ['pending']);
  assert.match(await pagina('/meus-ingressos', participante), /Desmarcado/);
});

test('X-F02-F03-02: lotação abaixo das vagas ocupadas é rejeitada; igual ou acima vale para a próxima compra', async () => {
  const id = await criarPublicado(t.app, organizador, { lotacao: '3' });
  await comprar(t.app, id, participante);
  await responderGateway(t.pool, id);
  await comprar(t.app, id, participante);
  const linha = async () => (await t.pool.query('SELECT * FROM eventos WHERE id = $1', [id])).rows[0];
  const antes = await linha();

  const recusa = await editar(id, { lotacao: '1', nome: 'Não grava' });
  assert.equal(recusa.statusCode, 422);
  assert.match(recusa.body, /lotação não pode ser menor que as vagas já ocupadas/);
  assert.match(recusa.body, /value="Não grava"/);
  assert.deepEqual(await linha(), antes);

  assert.equal((await editar(id, { lotacao: '2' })).statusCode, 302);
  assert.equal((await comprar(t.app, id, participante)).statusCode, 409);
  assert.equal((await editar(id, { lotacao: '3' })).statusCode, 302);
  assert.equal((await comprar(t.app, id, participante)).statusCode, 302);
});

test('X-F02-F03-03: mudança de preço só vale para as compras seguintes', async () => {
  const id = await criarPublicado(t.app, organizador, { preco: '100,00' });
  await comprar(t.app, id, participante);
  await editar(id, { preco: '150,00' });
  await comprar(t.app, id, participante);
  assert.deepEqual(
    (await ingressosDo(t.pool, id)).map((i) => i.preco_pago_centavos),
    [10_000, 15_000],
  );
});

test('compra que esperou a trava usa preço, lotação e hora de depois da espera', async () => {
  const id = await criarPublicado(t.app, organizador, { preco: '100,00', lotacao: '9' });
  const compras: ReturnType<typeof comprar>[] = [];
  let liberada = new Date(0);
  process.env.GATEWAY_ESCALA_ATRASO = '0';
  try {
    await emTransacao(t.pool, async (tx) => {
      await travarEvento(tx, id);
      compras.push(comprar(t.app, id, participante), comprar(t.app, id, participante));
      await esperarFilaDaTrava(t.pool, 2);
      await tx.query('UPDATE eventos SET preco_centavos = 15000, lotacao = 1 WHERE id = $1', [id]);
      liberada = (await tx.query('SELECT clock_timestamp() AS hora')).rows[0].hora;
    });
    assert.deepEqual((await Promise.all(compras)).map((r) => r.statusCode).sort(), [302, 409]);
  } finally {
    delete process.env.GATEWAY_ESCALA_ATRASO;
  }
  const [ingresso, ...outros] = await ingressosDo(t.pool, id);
  assert.equal(outros.length, 0);
  assert.equal(ingresso.preco_pago_centavos, 15_000);
  assert.ok(ingresso.responder_em >= liberada, 'o prazo do gateway começou antes de a compra acontecer');
});

test('F03-CA-07: a cobrança vence na faixa do cartão, contada da compra', async () => {
  const id = await criarPublicado(t.app, organizador, { lotacao: '4' });
  for (const cartao of [APROVADO, RECUSADO, APROVADO_LENTO, RECUSADO_LENTO]) {
    await comprar(t.app, id, participante, cartao);
  }
  for (const { cartao_final, criado_em, responder_em } of await ingressosDo(t.pool, id)) {
    const [minimo, maximo] = ['0003', '0004'].includes(cartao_final) ? [30, 40] : [2, 5];
    const prazo = (responder_em - criado_em) / 1000;
    assert.ok(prazo > minimo && prazo < maximo, `${cartao_final}: ${prazo}`);
  }
  await responderGateway(t.pool, id);
  assert.deepEqual(await status(id), ['confirmed', 'declined', 'confirmed', 'declined']);
});

test('compra pela API não tem participante; ingresso é achado por id e, no evento dele, por código', async () => {
  const [id, outro] = await Promise.all([criarPublicado(t.app, organizador), criarPublicado(t.app, organizador)]);
  const compra = { eventoId: id, email: 'parceiro@x.test', cartao: APROVADO, canal: 'api' } as const;
  const resultado = await comprarIngresso(t.pool, { ...compra, participanteId: null });
  assert.equal(resultado.tipo, 'criado');
  if (resultado.tipo !== 'criado') return;
  const { ingresso } = resultado;
  assert.match(ingresso.id, /^tkt_[A-Za-z0-9]{10}$/);
  assert.deepEqual(ingresso, {
    id: ingresso.id,
    codigo: ingresso.codigo,
    eventoId: id,
    participanteId: null,
    compradorEmail: 'parceiro@x.test',
    canal: 'api',
    status: 'pending',
    precoPagoCentavos: 10_000,
    checkedInAt: null,
  });
  assert.deepEqual(await buscarIngresso(t.pool, ingresso.id), ingresso);
  assert.deepEqual(await buscarPorCodigo(t.pool, id, ingresso.codigo), ingresso);
  assert.equal(await buscarPorCodigo(t.pool, outro, ingresso.codigo), null);
  for (const texto of ['', '\0', 'tkt_0000000000', 'ZZZZZZZZ']) {
    assert.equal(await buscarIngresso(t.pool, texto), null);
    assert.equal(await buscarPorCodigo(t.pool, id, texto), null);
  }
  assert.equal((await listarAVenda(t.pool)).find((e) => e.id === id)?.vagas, 1);
  await assert.rejects(comprarIngresso(t.pool, { ...compra, participanteId: null, cartao: '123' }), /cartão/);
});

test('F03-CA-05: código repetido é trocado antes de gravar', async () => {
  const eventoId = await criarPublicado(t.app, organizador);
  const novo = {
    eventoId,
    participanteId: null,
    compradorEmail: 'x@y.test',
    canal: 'api',
    precoPagoCentavos: 1,
  } as const;
  const primeiro = await emTransacao(t.pool, (tx) => criarIngresso(tx, novo));
  const fila = [primeiro.codigo, primeiro.codigo];
  const segundo = await emTransacao(t.pool, (tx) => criarIngresso(tx, novo, () => fila.shift() ?? gerarCodigo()));
  assert.equal(fila.length, 0);
  assert.notEqual(segundo.codigo, primeiro.codigo);
  await assert.rejects(
    emTransacao(t.pool, (tx) => criarIngresso(tx, novo, () => primeiro.codigo)),
    /código de ingresso único/,
  );
});

test('o banco recusa dados que contrariam as regras', async () => {
  const id = await criarPublicado(t.app, organizador);
  await comprar(t.app, id, participante);
  await comprar(t.app, id, participante);
  const [a, b] = await ingressosDo(t.pool, id);
  const mudar = (campos: string) => t.pool.query(`UPDATE ingressos SET ${campos} WHERE id = $1`, [a.id]);
  for (const campos of [
    `status = 'pago'`,
    'preco_pago_centavos = 0',
    `codigo = '${b.codigo}'`,
    `codigo = 'abc'`,
    'checked_in_at = now()',
    'participante_id = NULL',
    `canal = 'api'`,
  ]) {
    await assert.rejects(mudar(campos), /violates (check|unique) constraint/, campos);
  }
  await assert.rejects(
    t.pool.query('UPDATE cobrancas SET cartao_final = $2 WHERE ingresso_id = $1', [a.id, APROVADO]),
    /violates check constraint/,
  );
  await mudar(`status = 'confirmed', checked_in_at = now()`);
  await mudar(`status = 'refunded'`);
});
