import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { liquidarEvento } from '../../src/pagamento/liquidacao.ts';
import { cookieDe, enviar } from './app.ts';

export const APROVADO = '4000000000000001';
export const RECUSADO = '4000000000000002';
export const APROVADO_LENTO = '4000000000000003';
export const RECUSADO_LENTO = '4000000000000004';

let contas = 0;

/** Cria uma conta de participante e devolve o cookie da sessão dela. */
export async function criarParticipante(app: FastifyInstance): Promise<string> {
  const campos = { nome: 'Comprador', email: `comprador${++contas}@catraca.test`, senha: 'comprador-123' };
  const resposta = await enviar(app, '/cadastro', campos);
  if (resposta.statusCode !== 302) throw new Error(`cadastro respondeu ${resposta.statusCode}`);
  return cookieDe(resposta);
}

export function comprar(app: FastifyInstance, eventoId: string, cookie: string, cartao = APROVADO) {
  return enviar(app, `/eventos/${eventoId}/comprar`, { cartao }, cookie);
}

/** Ingressos do evento com a cobrança de cada um, na ordem da compra. */
export async function ingressosDo(pool: pg.Pool, eventoId: string) {
  const { rows } = await pool.query(
    'SELECT * FROM ingressos JOIN cobrancas ON ingresso_id = id WHERE evento_id = $1 ORDER BY criado_em',
    [eventoId],
  );
  return rows;
}

export async function vencerCobrancas(pool: pg.Pool, eventoId: string): Promise<void> {
  await pool.query(
    `UPDATE cobrancas SET responder_em = now() FROM ingressos
     WHERE id = ingresso_id AND evento_id = $1 AND processada_em IS NULL`,
    [eventoId],
  );
}

/** Faz o gateway responder agora a todas as compras do evento, sem esperar o worker. */
export async function responderGateway(pool: pg.Pool, eventoId: string): Promise<void> {
  await vencerCobrancas(pool, eventoId);
  await liquidarEvento(pool, eventoId, (erro) => {
    throw erro;
  });
}
