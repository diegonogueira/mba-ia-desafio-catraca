import { createHash, randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from '../db/pool.ts';
import type { Usuario } from './usuarios.ts';

const COOKIE = 'catraca_sessao';
const DURACAO_SEGUNDOS = 7 * 24 * 60 * 60;

/** O banco guarda só o hash: quem lê a tabela não consegue usar as sessões. */
function hashDoToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function abrirSessao(db: Db, reply: FastifyReply, usuarioId: string): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  await db.query('DELETE FROM sessoes WHERE expira_em <= now()');
  await db.query(
    'INSERT INTO sessoes (token_hash, usuario_id, expira_em) VALUES ($1, $2, now() + make_interval(secs => $3))',
    [hashDoToken(token), usuarioId, DURACAO_SEGUNDOS],
  );
  reply.setCookie(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', maxAge: DURACAO_SEGUNDOS });
}

export async function encerrarSessao(db: Db, req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = req.cookies[COOKIE];
  if (token) await db.query('DELETE FROM sessoes WHERE token_hash = $1', [hashDoToken(token)]);
  reply.clearCookie(COOKIE, { path: '/' });
}

export async function usuarioDaSessao(db: Db, req: FastifyRequest): Promise<Usuario | null> {
  const token = req.cookies[COOKIE];
  if (!token) return null;
  const { rows } = await db.query<Usuario>(
    `SELECT u.id, u.nome, u.email, u.papel FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
     WHERE s.token_hash = $1 AND s.expira_em > now()`,
    [hashDoToken(token)],
  );
  return rows[0] ?? null;
}
