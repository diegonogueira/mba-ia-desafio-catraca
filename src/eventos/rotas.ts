import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { usuarioLogado } from '../auth/guardas.ts';
import { formatarData } from '../ui/formatos.ts';
import { type Html, html } from '../ui/html.ts';
import { listaDeErros, pagina, responderHtml } from '../ui/layout.ts';
import { formularioEvento } from './formulario.ts';
import { comEvento, eventoNaoEncontrado, ROTULO_STATUS, renderizarGestao, responderConflito } from './gestao.ts';
import { criarEvento, type Evento, listarDoOrganizador } from './repo.ts';
import { editarEvento, podeEditar, publicarEvento } from './servico.ts';
import { lerValores, type ValoresEvento, validarEvento } from './validacao.ts';

const SEM_EDICAO = 'Evento cancelado não pode ser editado.';

function paginaLista(req: FastifyRequest, eventos: Evento[]): Html {
  const tabela = html`<table>
<thead><tr><th>Evento</th><th>Início</th><th>Estado</th></tr></thead>
<tbody>${eventos.map(
    (evento) => html`<tr>
<td><a href="/organizador/eventos/${evento.id}">${evento.nome}</a></td>
<td>${formatarData(evento.inicio)}</td>
<td>${ROTULO_STATUS[evento.status]}</td>
</tr>`,
  )}</tbody>
</table>`;
  return pagina(
    req,
    'Meus eventos',
    html`<p><a href="/organizador/eventos/novo">Criar evento</a></p>
${eventos.length > 0 ? tabela : html`<p>Você ainda não tem eventos.</p>`}`,
  );
}

function paginaNovo(req: FastifyRequest, valores?: ValoresEvento, erros: string[] = []): Html {
  return pagina(
    req,
    'Criar evento',
    html`${listaDeErros(erros)}
${formularioEvento('/organizador/eventos', 'Criar rascunho', valores)}`,
  );
}

/** Registradas dentro de `rotasOrganizador`, que aplica a guarda. */
export async function rotasEventos(app: FastifyInstance, { pool }: { pool: pg.Pool }) {
  app.get('/organizador', async (req, reply) =>
    responderHtml(reply, paginaLista(req, await listarDoOrganizador(pool, usuarioLogado(req).id))),
  );

  app.get('/organizador/eventos/novo', async (req, reply) => responderHtml(reply, paginaNovo(req)));

  app.post('/organizador/eventos', async (req, reply) => {
    const valores = lerValores(req.body);
    const { dados, erros } = validarEvento(valores);
    if (!dados) return responderHtml(reply, paginaNovo(req, valores, erros), 422);
    const id = await criarEvento(pool, usuarioLogado(req).id, dados);
    return reply.redirect(`/organizador/eventos/${id}`);
  });

  app.get(
    '/organizador/eventos/:id',
    comEvento(pool, (evento, req, reply) => renderizarGestao(pool, req, reply, evento)),
  );

  app.post(
    '/organizador/eventos/:id/editar',
    comEvento(pool, async (evento, req, reply) => {
      // Antes da validação, para que a mensagem seja a do estado. A conferência que vale é a de editarEvento.
      if (!podeEditar(evento)) return responderConflito(pool, req, reply, evento, SEM_EDICAO);
      const valores = lerValores(req.body);
      const { dados, erros } = validarEvento(valores);
      if (!dados) return renderizarGestao(pool, req, reply, evento, { status: 422, erros, valores });

      const resultado = await editarEvento(pool, evento.id, evento.organizadorId, dados);
      if (resultado === 'nao_encontrado') return eventoNaoEncontrado(req, reply);
      if (resultado === 'cancelado') return responderConflito(pool, req, reply, evento, SEM_EDICAO);
      if (resultado === 'lotacao_insuficiente') {
        const erros = ['A lotação não pode ser menor que as vagas já ocupadas (ingressos pendentes e confirmados).'];
        return renderizarGestao(pool, req, reply, evento, { status: 422, erros, valores });
      }
      return reply.redirect(`/organizador/eventos/${evento.id}`);
    }),
  );

  app.post(
    '/organizador/eventos/:id/publicar',
    comEvento(pool, async (evento, req, reply) => {
      const resultado = await publicarEvento(pool, evento.id, evento.organizadorId);
      if (resultado === 'nao_encontrado') return eventoNaoEncontrado(req, reply);
      if (resultado === 'ja_publicado') {
        return responderConflito(pool, req, reply, evento, 'Este evento já está publicado.');
      }
      if (resultado === 'cancelado') {
        return responderConflito(pool, req, reply, evento, 'Evento cancelado não pode ser publicado.');
      }
      return reply.redirect(`/organizador/eventos/${evento.id}`);
    }),
  );
}
