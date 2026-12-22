import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type AppDeTeste, abrir, cookieDe, entrar, enviar, iniciarApp, SEED } from '../apoio/app.ts';

let t: AppDeTeste;
before(async () => {
  t = await iniciarApp();
});
after(() => t.encerrar());

test('F01-CA-03: visitante vai para o login, participante recebe 403 e organizador entra', async () => {
  const visitante = await abrir(t.app, '/organizador');
  assert.equal(visitante.statusCode, 302);
  assert.equal(visitante.headers.location, '/entrar');
  assert.equal((await abrir(t.app, '/organizador', 'catraca_sessao=inventado')).statusCode, 302);
  assert.equal((await abrir(t.app, '/organizador', await entrar(t.app, SEED.participante))).statusCode, 403);
  assert.equal((await abrir(t.app, '/organizador', await entrar(t.app, SEED.organizadorA))).statusCode, 200);
});

test('F01-CA-03: o cadastro ignora o campo papel', async () => {
  const resposta = await enviar(t.app, '/cadastro', {
    nome: 'Esperto',
    email: 'esperto@exemplo.com',
    senha: 'segredo',
    papel: 'organizador',
  });
  assert.equal(resposta.statusCode, 302);
  assert.equal((await abrir(t.app, '/organizador', cookieDe(resposta))).statusCode, 403);
});

test('POST de outra origem é recusado; mesma origem e cabeçalho ausente são aceitos', async () => {
  const cookie = await entrar(t.app, SEED.organizadorA);
  for (const origin of ['http://malicioso.test', 'http://localhost:9999', 'null', '']) {
    const resposta = await enviar(t.app, '/sair', {}, cookie, { host: 'localhost:8377', origin });
    assert.equal(resposta.statusCode, 403, `Origin: ${origin}`);
  }
  assert.equal((await abrir(t.app, '/organizador', cookie)).statusCode, 200, 'a sessão continua');

  const login = (cabecalhos: Record<string, string>) =>
    enviar(t.app, '/entrar', SEED.participante, '', { host: 'localhost:8377', ...cabecalhos });
  assert.equal((await login({ origin: 'http://localhost:8377' })).statusCode, 302);
  assert.equal((await login({})).statusCode, 302);
});

test('páginas públicas, saúde e erros', async () => {
  for (const url of ['/', '/entrar', '/cadastro']) {
    const resposta = await abrir(t.app, url);
    assert.equal(resposta.statusCode, 200);
    assert.match(resposta.body, /<html lang="pt-BR">/);
  }
  assert.deepEqual((await abrir(t.app, '/saude')).json(), { status: 'ok' });
  assert.equal((await abrir(t.app, '/nao-existe')).statusCode, 404);
  const semFormato = await t.app.inject({
    method: 'POST',
    url: '/entrar',
    headers: { 'content-type': 'application/xml' },
    payload: '<a/>',
  });
  assert.equal(semFormato.statusCode, 415);
});
