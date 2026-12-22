import type { FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { usuarioLogado } from '../auth/guardas.ts';
import { secaoCancelamento } from '../cancelamento/secao.ts';
import { secaoCheckin } from '../checkin/secao.ts';
import type { MensagemCheckin } from '../checkin/servico.ts';
import type { Db } from '../db/pool.ts';
import { secaoPainel } from '../painel/secao.ts';
import { formatarData, formatarPreco } from '../ui/formatos.ts';
import { type Html, html } from '../ui/html.ts';
import { listaDeErros, pagina, responderErro, responderHtml } from '../ui/layout.ts';
import { formularioEvento } from './formulario.ts';
import { carregarEventoDoDono, type Evento, type StatusEvento } from './repo.ts';
import { podeEditar, podePublicar } from './servico.ts';
import { paraValores, type ValoresEvento } from './validacao.ts';

export const ROTULO_STATUS: Record<StatusEvento, string> = {
  rascunho: 'Rascunho',
  publicado: 'Publicado',
  cancelado: 'Cancelado',
};

/** Resultado de uma operação, para a seção que a oferece. Cada feature acrescenta o seu campo. */
export type ResultadoGestao = {
  /** Edição rejeitada: o que foi digitado volta ao formulário. */
  valores?: ValoresEvento;
  checkin?: MensagemCheckin;
};
export type ContextoGestao = ResultadoGestao & { db: Db; evento: Evento };
/** Devolve false quando a seção não se aplica ao estado do evento. */
export type SecaoGestao = (ctx: ContextoGestao) => Html | false | Promise<Html | false>;

const secaoPublicacao: SecaoGestao = ({ evento }) =>
  podePublicar(evento) &&
  html`<section>
<h2>Publicação</h2>
<p>O rascunho ainda não aparece na vitrine.</p>
<form method="post" action="/organizador/eventos/${evento.id}/publicar"><button>Publicar</button></form>
</section>`;

const secaoEdicao: SecaoGestao = ({ evento, valores }) =>
  podeEditar(evento) &&
  html`<section>
<h2>Editar</h2>
${formularioEvento(`/organizador/eventos/${evento.id}/editar`, 'Salvar', valores ?? paraValores(evento))}
</section>`;

/** Ponto de extensão da página. A seção de cada feature fica na pasta dela. */
const secoes: SecaoGestao[] = [
  // Na ordem de exibição, uma por linha.
  secaoPainel,
  secaoPublicacao,
  secaoCheckin,
  secaoEdicao,
  secaoCancelamento,
];

export async function renderizarGestao(
  db: Db,
  req: FastifyRequest,
  reply: FastifyReply,
  evento: Evento,
  { status = 200, erros = [], ...resultado }: ResultadoGestao & { status?: number; erros?: string[] } = {},
): Promise<FastifyReply> {
  const partes = await Promise.all(secoes.map((secao) => secao({ db, evento, ...resultado })));
  const corpo = html`${listaDeErros(erros)}
<ul>
<li>Estado: ${ROTULO_STATUS[evento.status]}</li>
<li>Início: ${formatarData(evento.inicio)}</li>
<li>Local: ${evento.local}</li>
<li>Lotação: ${evento.lotacao}</li>
<li>Preço: ${formatarPreco(evento.precoCentavos)}</li>
</ul>
${partes}
<p><a href="/organizador">Voltar para meus eventos</a></p>`;
  return responderHtml(reply, pagina(req, evento.nome, corpo), status);
}

export function eventoNaoEncontrado(req: FastifyRequest, reply: FastifyReply): FastifyReply {
  return responderErro(req, reply, 404, 'Evento não encontrado', 'Este evento não existe.');
}

/** Handler de `/organizador/eventos/:id...`: só chama `tratar` com evento de quem está logado; senão, 404. */
export function comEvento(
  pool: pg.Pool,
  tratar: (evento: Evento, req: FastifyRequest, reply: FastifyReply) => Promise<FastifyReply>,
) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const evento = await carregarEventoDoDono(pool, id, usuarioLogado(req).id);
    return evento ? tratar(evento, req, reply) : eventoNaoEncontrado(req, reply);
  };
}

/** 409 com a mensagem na página de gestão, relida porque o estado pode ter mudado durante a requisição. */
export async function responderConflito(
  pool: pg.Pool,
  req: FastifyRequest,
  reply: FastifyReply,
  evento: Evento,
  mensagem: string,
): Promise<FastifyReply> {
  const atual = await carregarEventoDoDono(pool, evento.id, evento.organizadorId);
  if (!atual) return eventoNaoEncontrado(req, reply);
  return renderizarGestao(pool, req, reply, atual, { status: 409, erros: [mensagem] });
}
