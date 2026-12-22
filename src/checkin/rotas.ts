import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { comEvento, eventoNaoEncontrado, renderizarGestao } from '../eventos/gestao.ts';
import { carregarEventoDoDono } from '../eventos/repo.ts';
import { campo } from '../http/campos.ts';
import { fazerCheckin } from './servico.ts';

/** Registradas dentro de `rotasOrganizador`, que aplica a guarda. */
export async function rotasCheckin(app: FastifyInstance, { pool }: { pool: pg.Pool }) {
  app.post(
    '/organizador/eventos/:id/checkin',
    comEvento(pool, async ({ id, organizadorId }, req, reply) => {
      const checkin = await fazerCheckin(pool, id, organizadorId, campo(req.body, 'codigo'));
      // Relido porque o estado pode ter mudado enquanto o check-in esperava a trava.
      const atual = checkin && (await carregarEventoDoDono(pool, id, organizadorId));
      return atual ? renderizarGestao(pool, req, reply, atual, { checkin }) : eventoNaoEncontrado(req, reply);
    }),
  );
}
