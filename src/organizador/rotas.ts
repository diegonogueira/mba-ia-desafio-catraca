import type { FastifyInstance } from 'fastify';
import { exigirOrganizador } from '../auth/guardas.ts';
import { html } from '../ui/html.ts';
import { pagina, responderHtml } from '../ui/layout.ts';

/** Área de organizador: a guarda vale para toda rota registrada aqui. */
export async function rotasOrganizador(app: FastifyInstance) {
  app.addHook('preHandler', exigirOrganizador);

  app.get('/organizador', async (req, reply) =>
    responderHtml(reply, pagina(req, 'Meus eventos', html`<p>Você ainda não tem eventos.</p>`)),
  );
}
