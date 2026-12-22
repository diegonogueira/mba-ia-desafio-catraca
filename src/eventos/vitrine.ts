import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { type EventoAVenda, listarAVenda, vagasDisponiveis, vagasOcupadas } from '../ingressos/vagas.ts';
import { formatarData, formatarPreco } from '../ui/formatos.ts';
import { type Html, html } from '../ui/html.ts';
import { listaDeErros, pagina, responderHtml } from '../ui/layout.ts';
import { eventoNaoEncontrado } from './gestao.ts';
import { carregarPublicado } from './repo.ts';

const ESGOTADO = 'Ingressos esgotados';

function paginaVitrine(req: FastifyRequest, eventos: EventoAVenda[]): Html {
  if (eventos.length === 0) return pagina(req, 'Eventos', html`<p>Nenhum evento à venda no momento.</p>`);
  return pagina(
    req,
    'Eventos',
    html`<table>
<thead><tr><th>Evento</th><th>Início</th><th>Local</th><th>Preço</th><th>Vagas disponíveis</th></tr></thead>
<tbody>${eventos.map(
      (evento) => html`<tr>
<td><a href="/eventos/${evento.id}">${evento.nome}</a></td>
<td>${formatarData(evento.inicio)}</td>
<td>${evento.local}</td>
<td>${formatarPreco(evento.precoCentavos)}</td>
<td>${evento.vagas > 0 ? evento.vagas : ESGOTADO}</td>
</tr>`,
    )}</tbody>
</table>`,
  );
}

/** O que cada um vê no lugar da compra. */
function compra(req: FastifyRequest, evento: EventoAVenda): Html {
  if (evento.vagas === 0) return html`<p><strong>${ESGOTADO}</strong></p>`;
  if (!req.usuario) return html`<p><a href="/entrar">Entre na sua conta</a> para comprar.</p>`;
  if (req.usuario.papel !== 'participante') return html`<p>Só contas de participante compram ingressos.</p>`;
  return html`<form method="post" action="/eventos/${evento.id}/comprar" novalidate>
<label for="cartao">Número do cartão (16 dígitos, sem espaços)</label>
<input id="cartao" name="cartao" inputmode="numeric" autocomplete="off" required>
<button>Comprar ingresso</button>
</form>`;
}

/** Com `erros`, o número digitado não volta ao formulário. */
export function paginaEvento(req: FastifyRequest, evento: EventoAVenda, erros: string[] = []): Html {
  return pagina(
    req,
    evento.nome,
    html`${listaDeErros(erros)}
<ul>
<li>Início: ${formatarData(evento.inicio)}</li>
<li>Local: ${evento.local}</li>
<li>Preço: ${formatarPreco(evento.precoCentavos)}</li>
<li>Vagas disponíveis: ${evento.vagas}</li>
</ul>
${compra(req, evento)}
<p><a href="/">Ver todos os eventos</a></p>`,
  );
}

/** Páginas públicas: só mostram evento publicado. */
export async function rotasVitrine(app: FastifyInstance, { pool }: { pool: pg.Pool }) {
  app.get('/', async (req, reply) => responderHtml(reply, paginaVitrine(req, await listarAVenda(pool))));

  app.get<{ Params: { id: string } }>('/eventos/:id', async (req, reply) => {
    const evento = await carregarPublicado(pool, req.params.id);
    if (!evento) return eventoNaoEncontrado(req, reply);
    const vagas = vagasDisponiveis(evento, await vagasOcupadas(pool, evento.id));
    return responderHtml(reply, paginaEvento(req, { ...evento, vagas }));
  });
}
