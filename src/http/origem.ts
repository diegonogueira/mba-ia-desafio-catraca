import type { FastifyReply, FastifyRequest } from 'fastify';
import { responderErro } from '../ui/layout.ts';

function mesmaOrigem(origem: string, host: string | undefined): boolean {
  // `Origin: null` (iframe isolado, por exemplo) não é uma URL e cai aqui como origem diferente.
  return URL.canParse(origem) && new URL(origem).host === host;
}

/**
 * Recusa formulário enviado por outro site. Cabeçalho ausente é aceito: navegadores o enviam em todo POST.
 * A API fica de fora porque não usa cookie: a chave é a autenticação.
 */
export async function recusarOutraOrigem(req: FastifyRequest, reply: FastifyReply) {
  // Rota desconhecida não tem `routeOptions.url`.
  const rota = req.routeOptions.url ?? req.url;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || rota.startsWith('/api/')) return;
  const { origin, host } = req.headers;
  if (origin !== undefined && !mesmaOrigem(origin, host)) {
    return responderErro(req, reply, 403, 'Requisição recusada', 'O formulário foi enviado de outro endereço.');
  }
}
