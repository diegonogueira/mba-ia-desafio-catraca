import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { emTransacao } from '../../src/db/tx.ts';
import { travarEvento } from '../../src/eventos/repo.ts';
import { type AppDeTeste, abrir, entrar, enviar, iniciarApp, SEED } from '../apoio/app.ts';
import { camposEvento, criarPublicado, criarRascunho, daquiA } from '../apoio/eventos.ts';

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

async function linha(id: string) {
  return (await t.pool.query('SELECT * FROM eventos WHERE id = $1', [id])).rows[0];
}

/** Atalho do teste: a transição de verdade é de F04. */
async function cancelar(id: string) {
  await t.pool.query(`UPDATE eventos SET status = 'cancelado' WHERE id = $1`, [id]);
}

test('F02-CA-01, F02-CA-03: evento criado é rascunho, do organizador logado, com página de gestão própria', async () => {
  const id = await criarRascunho(t.app, a, { nome: 'Criado <b>', preco: '1.000,00', organizador_id: '2' });
  const { rows } = await t.pool.query('SELECT id FROM usuarios WHERE email = $1', [SEED.organizadorA.email]);
  const evento = await linha(id);
  assert.equal(evento.status, 'rascunho');
  assert.equal(evento.organizador_id, rows[0].id);
  assert.equal(evento.preco_centavos, 100_000);

  const pagina = await abrir(t.app, gestao(id), a);
  assert.equal(pagina.statusCode, 200);
  assert.match(pagina.body, /Criado &lt;b&gt;/);
  assert.match(pagina.body, /Estado: Rascunho/);
  assert.match(pagina.body, /R\$ 1\.000,00/);
  assert.match(pagina.body, /\/publicar"/);

  const lista = (await abrir(t.app, '/organizador', a)).body;
  assert.ok(lista.includes(`<a href="${gestao(id)}">Criado &lt;b&gt;</a>`));
});

test('F02-CA-01: criação inválida responde 422, mantém o digitado e não grava', async () => {
  const total = async () => (await t.pool.query('SELECT count(*)::int AS n FROM eventos')).rows[0].n;
  const antes = await total();
  const casos: [Record<string, string>, RegExp][] = [
    [{ inicio: daquiA(-1) }, /precisa estar no futuro/],
    [{ inicio: '2027-02-31T10:00' }, /data e hora de início válidas/],
    [{ inicio: '9999-01-01T10:00' }, /até o ano 2100/],
    [{ lotacao: '0' }, /número inteiro a partir de 1/],
    [{ lotacao: '1,5' }, /número inteiro a partir de 1/],
    [{ lotacao: '2147483648' }, /lotação máxima/],
    [{ preco: '0' }, /maior que zero/],
    [{ preco: '99999999999' }, /preço máximo/],
    [{ nome: ' ' }, /Informe o nome/],
    [{ nome: 'a\0b' }, /Informe o nome/],
    [{ local: '' }, /Informe o local/],
  ];
  for (const [mudanca, mensagem] of casos) {
    const resposta = await enviar(t.app, '/organizador/eventos', camposEvento(mudanca), a);
    assert.equal(resposta.statusCode, 422, JSON.stringify(mudanca));
    assert.match(resposta.body, mensagem);
    assert.match(resposta.body, /value="2147483648"|value="Show"|value="Praça Central"/);
  }
  assert.equal((await enviar(t.app, '/organizador/eventos', {}, a)).statusCode, 422);
  assert.equal(await total(), antes);
});

test('F02-CA-02: rascunho fica fora da vitrine; publicado aparece com nome, data, local e preço', async () => {
  const id = await criarRascunho(t.app, a, { nome: 'Estreia', inicio: '2099-03-04T20:30', local: 'Teatro' });
  assert.doesNotMatch((await abrir(t.app, '/')).body, /Estreia/);
  assert.equal((await abrir(t.app, `/eventos/${id}`)).statusCode, 404);
  assert.equal((await abrir(t.app, `/eventos/${id}`, a)).statusCode, 404);

  const publicacao = await enviar(t.app, `${gestao(id)}/publicar`, {}, a);
  assert.equal(publicacao.statusCode, 302);
  assert.equal(publicacao.headers.location, gestao(id));
  assert.ok((await abrir(t.app, '/')).body.includes(`href="/eventos/${id}"`));
  for (const url of ['/', `/eventos/${id}`]) {
    const { body } = await abrir(t.app, url);
    for (const texto of ['Estreia', '04/03/2099, 20:30', 'Teatro', 'R$ 100,00']) assert.ok(body.includes(texto), texto);
  }
});

test('F02-CA-03: o dono edita todos os campos, e a vitrine mostra os valores novos', async () => {
  const id = await criarPublicado(t.app, a, { nome: 'Antigo' });
  const novos = { nome: 'Novo nome', inicio: '2098-01-02T09:05', local: 'Outro lugar', lotacao: '7', preco: '25.50' };
  assert.equal((await enviar(t.app, `${gestao(id)}/editar`, novos, a)).statusCode, 302);
  const vitrine = (await abrir(t.app, `/eventos/${id}`)).body;
  for (const texto of ['Novo nome', '02/01/2098, 09:05', 'Outro lugar', 'R$ 25,50']) assert.ok(vitrine.includes(texto));
  const pagina = (await abrir(t.app, gestao(id), a)).body;
  for (const valor of ['Novo nome', '2098-01-02T09:05', 'Outro lugar', '7', '25,50']) {
    assert.ok(pagina.includes(`value="${valor}"`), valor);
  }
  assert.match(pagina, /Estado: Publicado/);
});

test('F02-CA-01: edição inválida responde 422 com o digitado e mantém os dados', async () => {
  const id = await criarPublicado(t.app, a, { nome: 'Intacto' });
  const antes = await linha(id);
  const invalidos = camposEvento({ nome: 'Rejeitado', inicio: daquiA(-1) });
  const resposta = await enviar(t.app, `${gestao(id)}/editar`, invalidos, a);
  assert.equal(resposta.statusCode, 422);
  assert.match(resposta.body, /precisa estar no futuro/);
  assert.match(resposta.body, /<h1>Intacto<\/h1>/);
  assert.match(resposta.body, /value="Rejeitado"/);
  assert.deepEqual(await linha(id), antes);
});

test('F02-CA-04, X-F01-F02-01: evento de outro organizador não aparece nem aceita operação', async () => {
  const id = await criarRascunho(t.app, a, { nome: 'Segredo', local: 'Esconderijo' });
  const antes = await linha(id);
  assert.doesNotMatch((await abrir(t.app, '/organizador', b)).body, /Segredo/);
  const respostas = await Promise.all([
    abrir(t.app, gestao(id), b),
    enviar(t.app, `${gestao(id)}/editar`, camposEvento({ nome: 'Tomado' }), b),
    enviar(t.app, `${gestao(id)}/editar`, {}, b),
    enviar(t.app, `${gestao(id)}/publicar`, {}, b),
  ]);
  const inexistente = await abrir(t.app, gestao('evt_0000000000'), b);
  for (const resposta of respostas) {
    assert.equal(resposta.statusCode, 404);
    assert.equal(resposta.body, inexistente.body, 'mesma resposta de evento inexistente');
  }
  assert.deepEqual(await linha(id), antes);
});

test('F02-CA-04: participante recebe 403 e visitante vai para o login, sem dados do evento', async () => {
  const id = await criarRascunho(t.app, a, { nome: 'Segredo' });
  const antes = await linha(id);
  const operacoes = (cookie: string) => [
    abrir(t.app, gestao(id), cookie),
    enviar(t.app, `${gestao(id)}/editar`, camposEvento(), cookie),
    enviar(t.app, `${gestao(id)}/publicar`, {}, cookie),
    enviar(t.app, '/organizador/eventos', camposEvento(), cookie),
  ];
  for (const resposta of await Promise.all(operacoes(participante))) {
    assert.equal(resposta.statusCode, 403);
    assert.doesNotMatch(resposta.body, /Segredo/);
  }
  for (const resposta of await Promise.all(operacoes(''))) {
    assert.equal(resposta.statusCode, 302);
    assert.equal(resposta.headers.location, '/entrar');
    assert.doesNotMatch(resposta.body, /Segredo/);
  }
  assert.deepEqual(await linha(id), antes);
});

test('publicar duas vezes, mesmo ao mesmo tempo, só vale uma: a outra responde 409', async () => {
  const id = await criarRascunho(t.app, a);
  const publicar = () => enviar(t.app, `${gestao(id)}/publicar`, {}, a);
  const respostas = await Promise.all([publicar(), publicar(), publicar()]);
  assert.deepEqual(respostas.map((r) => r.statusCode).sort(), [302, 409, 409]);
  const antes = await linha(id);
  const repetida = await publicar();
  assert.equal(repetida.statusCode, 409);
  assert.match(repetida.body, /já está publicado/);
  assert.deepEqual(await linha(id), antes);
});

test('evento cancelado não oferece nem aceita edição e publicação, e sai da vitrine', async () => {
  const id = await criarPublicado(t.app, a, { nome: 'Desmarcado' });
  await cancelar(id);
  const antes = await linha(id);
  const pagina = (await abrir(t.app, gestao(id), a)).body;
  assert.match(pagina, /Estado: Cancelado/);
  assert.doesNotMatch(pagina, /\/editar|\/publicar/);
  for (const [acao, campos] of [
    ['editar', camposEvento()],
    ['editar', {}],
    ['publicar', {}],
  ] as const) {
    const resposta = await enviar(t.app, `${gestao(id)}/${acao}`, campos, a);
    assert.equal(resposta.statusCode, 409);
    assert.match(resposta.body, /Evento cancelado não pode ser/);
  }
  assert.deepEqual(await linha(id), antes);
  assert.doesNotMatch((await abrir(t.app, '/')).body, /Desmarcado/);
  assert.equal((await abrir(t.app, `/eventos/${id}`)).statusCode, 404);
});

test('edição e publicação esperam a trava do evento e respeitam o cancelamento feito nela', async () => {
  for (const [acao, campos] of [
    ['editar', camposEvento({ nome: 'Tarde demais' })],
    ['publicar', {}],
  ] as const) {
    const id = await criarRascunho(t.app, a);
    let resposta: ReturnType<typeof enviar> | undefined;
    await emTransacao(t.pool, async (tx) => {
      await travarEvento(tx, id);
      resposta = enviar(t.app, `${gestao(id)}/${acao}`, campos, a);
      // Só segue quando a requisição já está parada na trava.
      const limite = Date.now() + 10_000;
      for (;;) {
        const { rows } = await t.pool.query(
          `SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        if (rows[0].n > 0) break;
        assert.ok(Date.now() < limite, 'a requisição não esperou a trava');
      }
      await tx.query(`UPDATE eventos SET status = 'cancelado' WHERE id = $1`, [id]);
    });
    assert.equal((await resposta)?.statusCode, 409, acao);
    const evento = await linha(id);
    assert.equal(evento.status, 'cancelado');
    assert.equal(evento.nome, 'Show');
  }
});

test('id qualquer na URL responde 404, nunca 500', async () => {
  for (const id of ['x', '%00', 'evt_%00', 'evt_123456789%00', 'evt_0000000000', '%27%20OR%201=1', 'a'.repeat(90)]) {
    assert.equal((await abrir(t.app, `/eventos/${id}`)).statusCode, 404, id);
    assert.equal((await abrir(t.app, gestao(id), a)).statusCode, 404, id);
    assert.equal((await enviar(t.app, `${gestao(id)}/editar`, camposEvento(), a)).statusCode, 404, id);
    assert.equal((await enviar(t.app, `${gestao(id)}/publicar`, {}, a)).statusCode, 404, id);
  }
  assert.equal((await abrir(t.app, '/eventos/%ff')).statusCode, 400);
  assert.equal((await abrir(t.app, `/eventos/${'a'.repeat(500)}`)).statusCode, 414);
});
