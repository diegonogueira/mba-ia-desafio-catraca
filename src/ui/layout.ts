import type { FastifyReply, FastifyRequest } from 'fastify';
import { type Html, html } from './html.ts';

const CSS = html`
  body { font: 1rem/1.5 system-ui, sans-serif; margin: 0; color: #1c1c1c; }
  header, main { max-width: 56rem; margin: 0 auto; padding: 1rem; }
  main { overflow-wrap: anywhere; }
  header { border-bottom: 1px solid #ccc; }
  nav { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; }
  nav form { margin: 0; }
  label { display: block; margin-top: .75rem; }
  input { font: inherit; padding: .4rem; width: 100%; max-width: 24rem; box-sizing: border-box; }
  button { font: inherit; padding: .4rem 1rem; }
  main form > button { margin-top: 1rem; }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; padding: .4rem; border-bottom: 1px solid #ddd; }
  .erro { color: #a40000; }
  .aviso { color: #0b6b2e; }
`;

function navegacao(req: FastifyRequest): Html {
  const { usuario } = req;
  if (!usuario) {
    return html`<a href="/">Eventos</a> <a href="/entrar">Entrar</a> <a href="/cadastro">Criar conta</a>`;
  }
  return html`<a href="/">Eventos</a>
    ${usuario.papel === 'organizador' && html`<a href="/organizador">Área do organizador</a>`}
    ${usuario.papel === 'participante' && html`<a href="/meus-ingressos">Meus ingressos</a>`}
    <span>${usuario.nome}</span>
    <form method="post" action="/sair"><button>Sair</button></form>`;
}

/** Página completa, com cabeçalho e navegação conforme o papel de quem acessa. */
export function pagina(req: FastifyRequest, titulo: string, corpo: Html): Html {
  return html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo} | Catraca</title>
<style>${CSS}</style>
</head>
<body>
<header><nav aria-label="Principal">${navegacao(req)}</nav></header>
<main>
<h1>${titulo}</h1>
${corpo}
</main>
</body>
</html>
`;
}

export function listaDeErros(erros: string[]): Html | false {
  return erros.length > 0 && html`<ul class="erro" role="alert">${erros.map((erro) => html`<li>${erro}</li>`)}</ul>`;
}

export function responderHtml(reply: FastifyReply, conteudo: Html, status = 200): FastifyReply {
  return reply
    .code(status)
    .type('text/html; charset=utf-8')
    .header('cache-control', 'no-store')
    .send(conteudo.toString());
}

/** Página de erro, sem dado nenhum do recurso pedido. */
export function responderErro(
  req: FastifyRequest,
  reply: FastifyReply,
  status: number,
  titulo: string,
  mensagem: string,
): FastifyReply {
  return responderHtml(reply, pagina(req, titulo, html`<p>${mensagem}</p>`), status);
}
