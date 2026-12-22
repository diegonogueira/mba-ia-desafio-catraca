import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { formatarData, formatarPreco } from '../ui/formatos.ts';
import { type Html, html } from '../ui/html.ts';
import { pagina, responderHtml } from '../ui/layout.ts';
import { eventoNaoEncontrado } from './gestao.ts';
import { carregarPublicado, type Evento, listarPublicados } from './repo.ts';

function paginaVitrine(req: FastifyRequest, eventos: Evento[]): Html {
  if (eventos.length === 0) return pagina(req, 'Eventos', html`<p>Nenhum evento à venda no momento.</p>`);
  return pagina(
    req,
    'Eventos',
    html`<table>
<thead><tr><th>Evento</th><th>Início</th><th>Local</th><th>Preço</th></tr></thead>
<tbody>${eventos.map(
      (evento) => html`<tr>
<td><a href="/eventos/${evento.id}">${evento.nome}</a></td>
<td>${formatarData(evento.inicio)}</td>
<td>${evento.local}</td>
<td>${formatarPreco(evento.precoCentavos)}</td>
</tr>`,
    )}</tbody>
</table>`,
  );
}

function paginaEvento(req: FastifyRequest, evento: Evento): Html {
  return pagina(
    req,
    evento.nome,
    html`<ul>
<li>Início: ${formatarData(evento.inicio)}</li>
<li>Local: ${evento.local}</li>
<li>Preço: ${formatarPreco(evento.precoCentavos)}</li>
</ul>
<p><a href="/">Ver todos os eventos</a></p>`,
  );
}

/** Páginas públicas: só mostram evento publicado. */
export async function rotasVitrine(app: FastifyInstance, { pool }: { pool: pg.Pool }) {
  app.get('/', async (req, reply) => responderHtml(reply, paginaVitrine(req, await listarPublicados(pool))));

  app.get<{ Params: { id: string } }>('/eventos/:id', async (req, reply) => {
    const evento = await carregarPublicado(pool, req.params.id);
    return evento ? responderHtml(reply, paginaEvento(req, evento)) : eventoNaoEncontrado(req, reply);
  });
}
