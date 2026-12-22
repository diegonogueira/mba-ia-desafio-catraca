import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import type pg from 'pg';
import { buildApp } from '../../src/app.ts';
import { semear } from '../../src/db/seed.ts';
import { criarBancoDeTeste } from './banco.ts';

export const SEED = {
  organizadorA: { email: 'organizador.a@catraca.test', senha: 'organizador-a-123' },
  organizadorB: { email: 'organizador.b@catraca.test', senha: 'organizador-b-123' },
  participante: { email: 'participante@catraca.test', senha: 'participante-123' },
};

export type AppDeTeste = { app: FastifyInstance; pool: pg.Pool; encerrar: () => Promise<void> };

/** App completo, com a seed, sobre um banco exclusivo. Chame `encerrar` no `after` do arquivo. */
export async function iniciarApp(): Promise<AppDeTeste> {
  const banco = await criarBancoDeTeste();
  await semear(banco.pool);
  const app = await buildApp({ pool: banco.pool });
  return {
    app,
    pool: banco.pool,
    encerrar: async () => {
      await app.close();
      await banco.encerrar();
    },
  };
}

export function abrir(app: FastifyInstance, url: string, cookie = ''): Promise<LightMyRequestResponse> {
  return app.inject({ method: 'GET', url, headers: { cookie } });
}

/** Envia um formulário, como o navegador faria. */
export function enviar(
  app: FastifyInstance,
  url: string,
  campos: Record<string, string> = {},
  cookie = '',
  cabecalhos: Record<string, string> = {},
): Promise<LightMyRequestResponse> {
  return app.inject({
    method: 'POST',
    url,
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie, ...cabecalhos },
    payload: new URLSearchParams(campos).toString(),
  });
}

/** Valor para o cabeçalho `cookie` com a sessão aberta pela resposta. */
export function cookieDe(resposta: LightMyRequestResponse): string {
  return resposta.cookies
    .filter((c) => c.value)
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');
}

export async function entrar(app: FastifyInstance, conta: { email: string; senha: string }): Promise<string> {
  const resposta = await enviar(app, '/entrar', conta);
  if (resposta.statusCode !== 302) throw new Error(`login de ${conta.email} respondeu ${resposta.statusCode}`);
  return cookieDe(resposta);
}
