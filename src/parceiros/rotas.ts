import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyError, FastifyInstance } from 'fastify';
import type pg from 'pg';
import { normalizarEmail } from '../auth/usuarios.ts';
import { campo } from '../http/campos.ts';
import { buscarIngresso } from '../ingressos/repo.ts';
import { comprarIngresso } from '../ingressos/servico.ts';
import { listarAVenda } from '../ingressos/vagas.ts';
import { cartaoValido } from '../pagamento/gateway.ts';
import { isoSaoPaulo } from './data.ts';

type Opcoes = { pool: pg.Pool; chave: string | undefined };
type ComId = { Params: { id: string } };

const resumo = (texto: string) => createHash('sha256').update(texto).digest();

/** API de parceiros, para registrar com o prefixo `/api/partner`. Todo erro sai como `{"error": "..."}`. */
export async function rotasParceiros(app: FastifyInstance, { pool, chave }: Opcoes) {
  if (!chave) throw new Error('PARTNER_API_KEY não definida');
  const esperada = resumo(chave);

  // Em `onRequest`, antes de o corpo ser lido.
  app.addHook('onRequest', async (req, reply) => {
    const recebida = req.headers['x-api-key'];
    // Resumos têm sempre o mesmo tamanho: a comparação não revela nem o da chave.
    if (typeof recebida !== 'string' || !timingSafeEqual(resumo(recebida), esperada)) {
      return reply.code(401).send({ error: 'unauthorized' });
    }
    if (req.is404) return reply.code(404).send({ error: 'not_found' });
  });
  // Sem um handler próprio, rota desconhecida sob o prefixo não passaria pelo hook acima.
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'not_found' }));

  // Só JSON: o formulário das telas não vale aqui.
  app.removeContentTypeParser('application/x-www-form-urlencoded');
  app.setErrorHandler<FastifyError>((erro, req, reply) => {
    // Abaixo de 500 só há recusa do corpo: JSON quebrado, vazio, grande demais ou de outro tipo.
    // Não vai para o log porque a mensagem cita trechos do corpo, que traz o cartão.
    if ((erro.statusCode ?? 500) < 500) return reply.code(422).send({ error: 'invalid_request' });
    req.log.error(erro);
    return reply.code(500).send({ error: 'internal_error' });
  });

  app.get('/events', async () =>
    (await listarAVenda(pool)).map((evento) => ({
      id: evento.id,
      name: evento.nome,
      startsAt: isoSaoPaulo(evento.inicio),
      priceCents: evento.precoCentavos,
      availableSeats: evento.vagas,
    })),
  );

  app.post<ComId>('/events/:id/purchases', async (req, reply) => {
    const email = normalizarEmail(campo(req.body, 'buyerEmail'));
    const cartao = campo(req.body, 'cardNumber');
    if (!email || !cartaoValido(cartao)) return reply.code(422).send({ error: 'invalid_request' });

    const compra = await comprarIngresso(pool, {
      eventoId: req.params.id,
      participanteId: null,
      email,
      cartao,
      canal: 'api',
    });
    if (compra.tipo === 'indisponivel') return reply.code(404).send({ error: 'event_not_available' });
    if (compra.tipo === 'esgotado') return reply.code(409).send({ error: 'sold_out' });
    const { id, codigo, status } = compra.ingresso;
    return reply.code(202).send({ ticketId: id, code: codigo, status });
  });

  app.get<ComId>('/tickets/:id', async (req, reply) => {
    const ingresso = await buscarIngresso(pool, req.params.id);
    if (!ingresso) return reply.code(404).send({ error: 'ticket_not_found' });
    return {
      ticketId: ingresso.id,
      code: ingresso.codigo,
      eventId: ingresso.eventoId,
      status: ingresso.status,
      checkedIn: ingresso.checkedInAt !== null,
    };
  });
}
