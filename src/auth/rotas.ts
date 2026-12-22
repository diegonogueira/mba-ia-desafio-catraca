import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { campo } from '../http/campos.ts';
import { type Html, html } from '../ui/html.ts';
import { pagina, responderHtml } from '../ui/layout.ts';
import { abrirSessao, encerrarSessao } from './sessao.ts';
import { autenticar, criarUsuario, normalizarEmail, type Papel } from './usuarios.ts';

const INICIO: Record<Papel, string> = { participante: '/', organizador: '/organizador' };

function listaDeErros(erros: string[]): Html | false {
  return erros.length > 0 && html`<ul class="erro" role="alert">${erros.map((erro) => html`<li>${erro}</li>`)}</ul>`;
}

function paginaCadastro(req: FastifyRequest, nome = '', email = '', erros: string[] = []): Html {
  return pagina(
    req,
    'Criar conta',
    html`${listaDeErros(erros)}
<form method="post" action="/cadastro" novalidate>
<label for="nome">Nome</label>
<input id="nome" name="nome" autocomplete="name" value="${nome}" required>
<label for="email">E-mail</label>
<input id="email" name="email" type="email" autocomplete="email" value="${email}" required>
<label for="senha">Senha</label>
<input id="senha" name="senha" type="password" autocomplete="new-password" required>
<button>Criar conta</button>
</form>
<p>Já tem conta? <a href="/entrar">Entrar</a></p>`,
  );
}

function paginaEntrar(req: FastifyRequest, email = '', erros: string[] = []): Html {
  return pagina(
    req,
    'Entrar',
    html`${listaDeErros(erros)}
<form method="post" action="/entrar" novalidate>
<label for="email">E-mail</label>
<input id="email" name="email" type="email" autocomplete="username" value="${email}" required>
<label for="senha">Senha</label>
<input id="senha" name="senha" type="password" autocomplete="current-password" required>
<button>Entrar</button>
</form>
<p>Ainda não tem conta? <a href="/cadastro">Criar conta</a></p>`,
  );
}

export async function rotasContas(app: FastifyInstance, { pool }: { pool: pg.Pool }) {
  app.get('/cadastro', async (req, reply) => responderHtml(reply, paginaCadastro(req)));

  app.post('/cadastro', async (req, reply) => {
    const nome = campo(req.body, 'nome').trim();
    const emailInformado = campo(req.body, 'email');
    const senha = campo(req.body, 'senha');
    const email = normalizarEmail(emailInformado);

    const erros: string[] = [];
    if (!nome) erros.push('Informe o nome.');
    else if (nome.length > 120 || /\p{Cc}/u.test(nome)) erros.push('Informe um nome válido, de até 120 caracteres.');
    if (!email) erros.push('Informe um e-mail válido.');
    if (!senha) erros.push('Informe a senha.');

    // O papel é fixo: nenhum campo do formulário cria organizador.
    const usuario =
      email && erros.length === 0 ? await criarUsuario(pool, { nome, email, senha, papel: 'participante' }) : null;
    if (!usuario) {
      if (erros.length === 0) erros.push('Este e-mail já tem uma conta.');
      return responderHtml(reply, paginaCadastro(req, nome, emailInformado, erros), 422);
    }
    await encerrarSessao(pool, req, reply);
    await abrirSessao(pool, reply, usuario.id);
    return reply.redirect(INICIO[usuario.papel]);
  });

  app.get('/entrar', async (req, reply) => responderHtml(reply, paginaEntrar(req)));

  app.post('/entrar', async (req, reply) => {
    const email = campo(req.body, 'email');
    const usuario = await autenticar(pool, email, campo(req.body, 'senha'));
    if (!usuario) return responderHtml(reply, paginaEntrar(req, email, ['E-mail ou senha incorretos.']), 401);
    await encerrarSessao(pool, req, reply);
    await abrirSessao(pool, reply, usuario.id);
    return reply.redirect(INICIO[usuario.papel]);
  });

  app.post('/sair', async (req, reply) => {
    await encerrarSessao(pool, req, reply);
    return reply.redirect('/');
  });
}
