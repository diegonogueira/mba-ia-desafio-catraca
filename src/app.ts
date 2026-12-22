import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type pg from 'pg';
import { rotasContas } from './auth/rotas.ts';
import { usuarioDaSessao } from './auth/sessao.ts';
import { rotasVitrine } from './eventos/vitrine.ts';
import { recusarOutraOrigem } from './http/origem.ts';
import { rotasIngressos } from './ingressos/rotas.ts';
import { rotasOrganizador } from './organizador/rotas.ts';
import { criarLiquidador } from './pagamento/liquidacao.ts';
import { rotasParceiros } from './parceiros/rotas.ts';
import { ajustarUrlDaApi } from './parceiros/url.ts';
import { responderErro } from './ui/layout.ts';

export type OpcoesApp = {
  pool: pg.Pool;
  /** Conexões só da liquidação, para uma fila de compras não atrasá-la. Sem elas, o gateway não responde. */
  poolLiquidacao?: pg.Pool;
  /** Chave da API de parceiros. Sem ela, vale PARTNER_API_KEY; sem nenhuma das duas, o app não sobe. */
  chaveParceiro?: string;
  logger?: boolean;
};

/** Monta o app sem abrir porta. Os pools são de quem chama, que os encerra depois de fechar o app. */
export async function buildApp({
  pool,
  poolLiquidacao,
  chaveParceiro = process.env.PARTNER_API_KEY,
  logger = false,
}: OpcoesApp): Promise<FastifyInstance> {
  const app = fastify({ logger, rewriteUrl: ajustarUrlDaApi });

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
  await app.register(rotasContas, { pool });
  await app.register(rotasVitrine, { pool });
  await app.register(rotasIngressos, { pool });
  await app.register(rotasOrganizador, { pool });
  await app.register(rotasParceiros, { prefix: '/api/partner', pool, chave: chaveParceiro });

  if (poolLiquidacao) {
    const liquidador = criarLiquidador(poolLiquidacao, (erro, eventoId) =>
      app.log.error({ err: erro, eventoId }, 'falha ao liquidar cobranças; nova tentativa em seguida'),
    );
    app.addHook('onReady', async () => liquidador.iniciar());
    app.addHook('onClose', () => liquidador.parar());
  }

  return app;
}
