import type { FastifyReply, FastifyRequest } from 'fastify';
import { responderErro } from '../ui/layout.ts';
import type { Papel, Usuario } from './usuarios.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** Dono da sessão, preenchido em toda requisição; null para visitante. */
    usuario: Usuario | null;
  }
}

function exigir(papel: Papel, mensagem: string) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.usuario) return reply.redirect('/entrar');
    if (req.usuario.papel !== papel) return responderErro(req, reply, 403, 'Acesso negado', mensagem);
  };
}

/** Hooks `preHandler`: visitante vai para o login; o outro papel recebe 403. */
export const exigirOrganizador = exigir('organizador', 'Esta área é só para organizadores.');
export const exigirParticipante = exigir('participante', 'Esta página é só para participantes.');

/** Quem está logado, em rota protegida por uma das guardas acima. */
export function usuarioLogado(req: FastifyRequest): Usuario {
  if (!req.usuario) throw new Error('rota sem guarda de acesso');
  return req.usuario;
}
