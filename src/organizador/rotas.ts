import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { exigirOrganizador } from '../auth/guardas.ts';
import { rotasCancelamento } from '../cancelamento/rotas.ts';
import { rotasCheckin } from '../checkin/rotas.ts';
import { rotasEventos } from '../eventos/rotas.ts';

/** Área de organizador: a guarda vale para toda rota registrada aqui, inclusive as das outras features. */
export async function rotasOrganizador(app: FastifyInstance, { pool }: { pool: pg.Pool }) {
  app.addHook('preHandler', exigirOrganizador);

  // Uma linha por feature.
  await app.register(rotasEventos, { pool });
  await app.register(rotasCancelamento, { pool });
  await app.register(rotasCheckin, { pool });
}
