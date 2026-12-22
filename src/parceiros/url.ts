import type { IncomingMessage } from 'node:http';

const MAIOR_PARAMETRO = 100; // maxParamLength padrão do Fastify

function chegaNaRota(trecho: string): boolean {
  try {
    decodeURIComponent(trecho);
    return trecho.length <= MAIOR_PARAMETRO;
  } catch {
    return false;
  }
}

/**
 * Para o `rewriteUrl` do Fastify, que recusa `%` mal formado (400) e id longo (414) antes de qualquer hook ou rota.
 * Na API, o trecho recusado vira `_`, que nunca é um id: a rota responde, com os erros na ordem do contrato.
 */
export function ajustarUrlDaApi({ url = '/' }: IncomingMessage): string {
  if (!url.startsWith('/api/partner/')) return url;
  const [caminho = ''] = url.split('?', 1);
  const trechos = caminho.split('/').map((trecho) => (chegaNaRota(trecho) ? trecho : '_'));
  return trechos.join('/') + url.slice(caminho.length);
}
