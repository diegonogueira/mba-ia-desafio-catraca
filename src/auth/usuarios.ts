import type { Db } from '../db/pool.ts';
import { conferirSenha, gerarHash } from './senha.ts';

export type Papel = 'participante' | 'organizador';
export type Usuario = { id: string; nome: string; email: string; papel: Papel };

/** E-mail aparado e em minúsculas, ou null se for mal formado. */
export function normalizarEmail(texto: string): string | null {
  const email = texto.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@\p{Cc}]+@[^\s@\p{Cc}]+$/u.test(email) ? email : null;
}

export async function buscarPorEmail(db: Db, email: string): Promise<(Usuario & { senhaHash: string }) | null> {
  const { rows } = await db.query<Usuario & { senhaHash: string }>(
    'SELECT id, nome, email, papel, senha_hash AS "senhaHash" FROM usuarios WHERE email = $1',
    [email],
  );
  return rows[0] ?? null;
}

/** Recebe o e-mail já normalizado. Devolve null se ele já tem conta. */
export async function criarUsuario(
  db: Db,
  dados: { nome: string; email: string; senha: string; papel: Papel },
): Promise<Usuario | null> {
  if (await buscarPorEmail(db, dados.email)) return null;
  // O ON CONFLICT cobre dois cadastros simultâneos com o mesmo e-mail.
  const { rows } = await db.query<Usuario>(
    `INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING RETURNING id, nome, email, papel`,
    [dados.nome, dados.email, await gerarHash(dados.senha), dados.papel],
  );
  return rows[0] ?? null;
}

// Conferido quando o e-mail não existe, para que a resposta leve o mesmo tempo.
const HASH_FALSO = gerarHash('conta inexistente');

export async function autenticar(db: Db, email: string, senha: string): Promise<Usuario | null> {
  const normalizado = normalizarEmail(email);
  const encontrado = normalizado ? await buscarPorEmail(db, normalizado) : null;
  const confere = await conferirSenha(senha, encontrado?.senhaHash ?? (await HASH_FALSO));
  if (!encontrado || !confere) return null;
  const { senhaHash: _, ...usuario } = encontrado;
  return usuario;
}
