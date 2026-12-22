import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

const resumo = (texto: string) => createHash('sha256').update(texto).digest();

/** API de parceiros, para registrar com o prefixo `/api/partner`. Todo erro sai como `{"error": "..."}`. */
export async function rotasParceiros(app: FastifyInstance, { chave }: { chave: string | undefined }) {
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
}
