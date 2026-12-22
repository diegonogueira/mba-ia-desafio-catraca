import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { exigirParticipante, usuarioLogado } from '../auth/guardas.ts';
import { eventoNaoEncontrado } from '../eventos/gestao.ts';
import { carregarPublicado } from '../eventos/repo.ts';
import { paginaEvento } from '../eventos/vitrine.ts';
import { campo } from '../http/campos.ts';
import { cartaoValido } from '../pagamento/gateway.ts';
import { formatarData } from '../ui/formatos.ts';
import { type Html, html } from '../ui/html.ts';
import { pagina, responderHtml } from '../ui/layout.ts';
import { type IngressoComEvento, listarDoParticipante, type StatusIngresso } from './repo.ts';
import { comprarIngresso } from './servico.ts';
import { vagasDisponiveis, vagasOcupadas } from './vagas.ts';

export const ROTULO_INGRESSO: Record<StatusIngresso, string> = {
  pending: 'pendente',
  confirmed: 'confirmado',
  declined: 'recusado',
  cancelled: 'cancelado',
  refunded: 'estornado',
};

function paginaMeusIngressos(req: FastifyRequest, ingressos: IngressoComEvento[]): Html {
  const tabela = html`<table>
<thead><tr><th>Evento</th><th>Início</th><th>Status</th><th>Código</th></tr></thead>
<tbody>${ingressos.map(
    (ingresso) => html`<tr>
<td>${ingresso.eventoNome}</td>
<td>${formatarData(ingresso.eventoInicio)}</td>
<td>${ROTULO_INGRESSO[ingresso.status]}</td>
<td>${ingresso.codigo}</td>
</tr>`,
  )}</tbody>
</table>`;
  return pagina(req, 'Meus ingressos', ingressos.length > 0 ? tabela : html`<p>Você ainda não tem ingressos.</p>`);
}

export async function rotasIngressos(app: FastifyInstance, { pool }: { pool: pg.Pool }) {
  app.addHook('preHandler', exigirParticipante);

  app.get('/meus-ingressos', async (req, reply) =>
    responderHtml(reply, paginaMeusIngressos(req, await listarDoParticipante(pool, usuarioLogado(req).id))),
  );

  app.post<{ Params: { id: string } }>('/eventos/:id/comprar', async (req, reply) => {
    const evento = await carregarPublicado(pool, req.params.id);
    if (!evento) return eventoNaoEncontrado(req, reply);

    const cartao = campo(req.body, 'cartao').trim();
    if (!cartaoValido(cartao)) {
      const vagas = vagasDisponiveis(evento, await vagasOcupadas(pool, evento.id));
      const erros = ['Informe os 16 dígitos do cartão, só com números.'];
      return responderHtml(reply, paginaEvento(req, { ...evento, vagas }, erros), 422);
    }

    const { id: participanteId, email } = usuarioLogado(req);
    const { tipo } = await comprarIngresso(pool, {
      eventoId: evento.id,
      participanteId,
      email,
      cartao,
      canal: 'vitrine',
    });
    if (tipo === 'indisponivel') return eventoNaoEncontrado(req, reply);
    // Vagas zeradas mesmo que uma tenha sido liberada agora: a página explica por que esta compra não foi aceita.
    if (tipo === 'esgotado') return responderHtml(reply, paginaEvento(req, { ...evento, vagas: 0 }), 409);
    return reply.redirect('/meus-ingressos');
  });
}
