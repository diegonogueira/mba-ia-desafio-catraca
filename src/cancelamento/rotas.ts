import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { comEvento, eventoNaoEncontrado, responderConflito } from '../eventos/gestao.ts';
import { cancelarEvento } from './servico.ts';

/** Registradas dentro de `rotasOrganizador`, que aplica a guarda. */
export async function rotasCancelamento(app: FastifyInstance, { pool }: { pool: pg.Pool }) {
  app.post(
    '/organizador/eventos/:id/cancelar',
    comEvento(pool, async (evento, req, reply) => {
      const resultado = await cancelarEvento(pool, evento.id, evento.organizadorId);
      if (resultado === 'nao_encontrado') return eventoNaoEncontrado(req, reply);
      if (resultado === 'nao_publicado') {
        return responderConflito(pool, req, reply, evento, 'Só um evento publicado pode ser cancelado.');
      }
      return reply.redirect(`/organizador/eventos/${evento.id}`);
    }),
  );
}
