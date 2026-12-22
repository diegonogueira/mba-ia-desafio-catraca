import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type AppDeTeste, abrir, cookieDe, entrar, enviar, iniciarApp, SEED } from '../apoio/app.ts';

let t: AppDeTeste;
before(async () => {
  t = await iniciarApp();
});
after(() => t.encerrar());

async function totalDeUsuarios(): Promise<number> {
  return (await t.pool.query('SELECT count(*)::int AS n FROM usuarios')).rows[0].n;
}

test('F01-CA-01: cadastro cria participante e já entra', async () => {
  const resposta = await enviar(t.app, '/cadastro', { nome: 'Zé <b>', email: ' Ze@Exemplo.com ', senha: 'segredo' });
  assert.equal(resposta.statusCode, 302);
  const inicio = await abrir(t.app, '/', cookieDe(resposta));
  assert.match(inicio.body, /Zé &lt;b&gt;/);
  assert.match(inicio.body, /Sair/);
  const { rows } = await t.pool.query("SELECT papel, senha_hash FROM usuarios WHERE email = 'ze@exemplo.com'");
  assert.equal(rows[0].papel, 'participante');
  assert.ok(!rows[0].senha_hash.includes('segredo'));
});

test('F01-CA-01: cadastro inválido ou repetido é rejeitado com mensagem e não cria conta', async () => {
  const antes = await totalDeUsuarios();
  const valido = { nome: 'Nova', email: 'nova@exemplo.com', senha: 'segredo' };
  const casos: [Record<string, string>, RegExp][] = [
    [{ ...valido, email: 'PARTICIPANTE@catraca.test' }, /Este e-mail já tem uma conta/],
    [{ ...valido, email: 'sem-arroba' }, /Informe um e-mail válido/],
    [{ ...valido, nome: '   ' }, /Informe o nome/],
    [{ ...valido, nome: 'a\0b' }, /Informe um nome válido/],
    [{ ...valido, senha: '' }, /Informe a senha/],
    [{}, /Informe o nome/],
  ];
  for (const [campos, mensagem] of casos) {
    const resposta = await enviar(t.app, '/cadastro', campos);
    assert.equal(resposta.statusCode, 422);
    assert.match(resposta.body, mensagem);
    assert.equal(cookieDe(resposta), '');
  }
  assert.equal(await totalDeUsuarios(), antes);
});

test('F01-CA-01: cadastros simultâneos com o mesmo e-mail criam uma conta só', async () => {
  const campos = { nome: 'Dupla', email: 'dupla@exemplo.com', senha: 'segredo' };
  const respostas = await Promise.all([1, 2, 3].map(() => enviar(t.app, '/cadastro', campos)));
  assert.deepEqual(respostas.map((r) => r.statusCode).sort(), [302, 422, 422]);
});

test('F01-CA-02: as contas da seed entram, sem diferenciar maiúsculas no e-mail', async () => {
  for (const conta of Object.values(SEED)) {
    assert.ok(await entrar(t.app, { ...conta, email: conta.email.toUpperCase() }));
  }
});

test('F01-CA-02: credencial errada é rejeitada com a mesma mensagem', async () => {
  for (const campos of [
    { ...SEED.participante, senha: 'errada' },
    { email: 'ninguem@exemplo.com', senha: 'errada' },
    { email: 'a\0@b.c', senha: 'x' },
    {},
  ]) {
    const resposta = await enviar(t.app, '/entrar', campos);
    assert.equal(resposta.statusCode, 401);
    assert.match(resposta.body, /E-mail ou senha incorretos/);
    assert.equal(cookieDe(resposta), '');
  }
});

test('F01-CA-02: depois de sair, o cookie antigo não vale mais', async () => {
  const cookie = await entrar(t.app, SEED.organizadorA);
  assert.equal((await abrir(t.app, '/organizador', cookie)).statusCode, 200);
  assert.equal((await enviar(t.app, '/sair', {}, cookie)).statusCode, 302);
  const depois = await abrir(t.app, '/organizador', cookie);
  assert.equal(depois.statusCode, 302);
  assert.equal(depois.headers.location, '/entrar');
});

test('sessão expirada não vale, e o banco só guarda o hash do token', async () => {
  const cookie = await entrar(t.app, SEED.organizadorB);
  const token = cookie.split('=')[1];
  const { rowCount } = await t.pool.query('SELECT 1 FROM sessoes WHERE token_hash = $1', [token]);
  assert.equal(rowCount, 0);
  await t.pool.query(`UPDATE sessoes SET expira_em = now() - interval '1 second'
    WHERE usuario_id = (SELECT id FROM usuarios WHERE email = 'organizador.b@catraca.test')`);
  assert.equal((await abrir(t.app, '/organizador', cookie)).statusCode, 302);
});

test('o cookie de sessão é httpOnly e SameSite=Lax', async () => {
  const cabecalho = String((await enviar(t.app, '/entrar', SEED.participante)).headers['set-cookie']);
  assert.match(cabecalho, /HttpOnly/);
  assert.match(cabecalho, /SameSite=Lax/);
});
