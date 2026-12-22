import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type pg from 'pg';
import { rotasContas } from './auth/rotas.ts';
import { usuarioDaSessao } from './auth/sessao.ts';
import { recusarOutraOrigem } from './http/origem.ts';
import { rotasOrganizador } from './organizador/rotas.ts';
import { html } from './ui/html.ts';
import { pagina, responderErro, responderHtml } from './ui/layout.ts';

export type OpcoesApp = { pool: pg.Pool; logger?: boolean };

/** Monta o app sem abrir porta. O pool é de quem chama, que também o encerra. */
export async function buildApp({ pool, logger = false }: OpcoesApp): Promise<FastifyInstance> {
  const app = fastify({ logger });

  await app.register(cookie);
  await app.register(formbody);

  app.decorateRequest('usuario', null);
  app.addHook('onRequest', async (req) => {
    req.usuario = await usuarioDaSessao(pool, req);
  });
  app.addHook('onRequest', recusarOutraOrigem);

  app.setNotFoundHandler((req, reply) =>
    responderErro(req, reply, 404, 'Página não encontrada', 'O endereço não existe.'),
  );
  app.setErrorHandler<FastifyError>((erro, req, reply) => {
    const status = erro.statusCode ?? 500;
    if (status < 500) {
      return responderErro(req, reply, status, 'Requisição inválida', 'Não foi possível entender o envio.');
    }
    req.log.error(erro);
    return responderErro(req, reply, 500, 'Erro inesperado', 'Algo deu errado. Tente de novo.');
  });

  app.get('/saude', async () => {
    await pool.query('SELECT 1');
    return { status: 'ok' };
  });
  app.get('/', async (req, reply) =>
    responderHtml(reply, pagina(req, 'Eventos', html`<p>Nenhum evento à venda no momento.</p>`)),
  );
  await app.register(rotasContas, { pool });
  await app.register(rotasOrganizador);

  return app;
}
