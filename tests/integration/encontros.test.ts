// Encontros da wave 4: cada passo usa a rota de verdade da outra feature, sem escrever no banco.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type AppDeTeste, abrir, entrar, enviar, iniciarApp, SEED } from '../apoio/app.ts';
import { criarPublicado } from '../apoio/eventos.ts';
import { comprar, ingressosDo, responderGateway } from '../apoio/ingressos.ts';

const MENSAGENS = [
  'Ingresso inválido para este evento',
  'Evento cancelado',
  'Ingresso não confirmado',
  'Ingresso já utilizado',
  'Entrada liberada',
];

let t: AppDeTeste;
let organizador: string;
let participante: string;
before(async () => {
  t = await iniciarApp();
  [organizador, participante] = await Promise.all([entrar(t.app, SEED.organizadorA), entrar(t.app, SEED.participante)]);
});
after(() => t.encerrar());

/** As mensagens de R10 que aparecem na página depois do check-in. */
async function checkin(id: string, codigo: string): Promise<string[]> {
  const { body } = await enviar(t.app, `/organizador/eventos/${id}/checkin`, { codigo }, organizador);
  return MENSAGENS.filter((m) => body.includes(m));
}

async function eventoConfirmado(): Promise<{ id: string; codigo: string }> {
  const id = await criarPublicado(t.app, organizador);
  await comprar(t.app, id, participante);
  await responderGateway(t.pool, id);
  return { id, codigo: (await ingressosDo(t.pool, id))[0].codigo };
}

test('X-F04-F06-01: check-in em evento cancelado pela tela mostra uma mensagem só, na ordem de R10', async () => {
  const [cancelado, outro] = await Promise.all([eventoConfirmado(), eventoConfirmado()]);
  assert.deepEqual(await checkin(cancelado.id, cancelado.codigo), ['Entrada liberada']);
  await enviar(t.app, `/organizador/eventos/${cancelado.id}/cancelar`, {}, organizador);

  assert.deepEqual(await checkin(cancelado.id, cancelado.codigo), ['Evento cancelado']);
  assert.deepEqual(await checkin(cancelado.id, outro.codigo), ['Ingresso inválido para este evento']);

  const gestao = await abrir(t.app, `/organizador/eventos/${cancelado.id}`, organizador);
  assert.match(gestao.body, /Evento cancelado/);
  assert.equal((await ingressosDo(t.pool, cancelado.id))[0].status, 'refunded');
});
