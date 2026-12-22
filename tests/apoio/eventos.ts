import type { FastifyInstance } from 'fastify';
import { enviar } from './app.ts';

/** Valor de `datetime-local` para daqui a tantos dias, em São Paulo. */
export function daquiA(dias: number): string {
  return new Date(Date.now() + (dias * 24 - 3) * 60 * 60 * 1000).toISOString().slice(0, 16);
}

/** Campos válidos do formulário de evento. */
export function camposEvento(mudancas: Record<string, string> = {}): Record<string, string> {
  return { nome: 'Show', inicio: daquiA(30), local: 'Praça Central', lotacao: '2', preco: '100,00', ...mudancas };
}

/** Cria um rascunho pela tela e devolve o id. */
export async function criarRascunho(
  app: FastifyInstance,
  cookie: string,
  mudancas: Record<string, string> = {},
): Promise<string> {
  const resposta = await enviar(app, '/organizador/eventos', camposEvento(mudancas), cookie);
  const id = String(resposta.headers.location).match(/^\/organizador\/eventos\/(evt_[A-Za-z0-9]{10})$/)?.[1];
  if (resposta.statusCode !== 302 || !id) throw new Error(`criar evento respondeu ${resposta.statusCode}`);
  return id;
}

export async function criarPublicado(
  app: FastifyInstance,
  cookie: string,
  mudancas: Record<string, string> = {},
): Promise<string> {
  const id = await criarRascunho(app, cookie, mudancas);
  const resposta = await enviar(app, `/organizador/eventos/${id}/publicar`, {}, cookie);
  if (resposta.statusCode !== 302) throw new Error(`publicar evento respondeu ${resposta.statusCode}`);
  return id;
}
