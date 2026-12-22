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

const CHAVE = { 'x-api-key': 'catraca-parceiro-local' };

async function comprarPelaApi(id: string) {
  return t.app.inject({
    method: 'POST',
    url: `/api/partner/events/${id}/purchases`,
    headers: CHAVE,
    payload: { buyerEmail: 'parceiro@example.com', cardNumber: '4000000000000001' },
  });
}
const consultar = async (caminho: string) =>
  (await t.app.inject({ method: 'GET', url: `/api/partner${caminho}`, headers: CHAVE })).json();

test('X-F05-F06-01: venda da API passa pelo check-in com o code da resposta', async () => {
  const id = await criarPublicado(t.app, organizador);
  const { ticketId, code } = (await comprarPelaApi(id)).json();
  assert.deepEqual(await checkin(id, code), ['Ingresso não confirmado']);
  await responderGateway(t.pool, id);
  assert.equal((await consultar(`/tickets/${ticketId}`)).checkedIn, false);

  assert.deepEqual(await checkin(id, code), ['Entrada liberada']);
  assert.deepEqual(await consultar(`/tickets/${ticketId}`), {
    ticketId,
    code,
    eventId: id,
    status: 'confirmed',
    checkedIn: true,
  });
});

test('X-F04-F05-01: evento cancelado pela tela sai da API, e as vendas dela são estornadas ou canceladas', async () => {
  const id = await criarPublicado(t.app, organizador);
  const confirmado = (await comprarPelaApi(id)).json();
  await responderGateway(t.pool, id);
  const pendente = (await comprarPelaApi(id)).json();
  await enviar(t.app, `/organizador/eventos/${id}/cancelar`, {}, organizador);

  const lista: { id: string }[] = await consultar('/events');
  assert.ok(!lista.some((evento) => evento.id === id));
  const recusada = await comprarPelaApi(id);
  assert.equal(recusada.statusCode, 404);
  assert.deepEqual(recusada.json(), { error: 'event_not_available' });

  await responderGateway(t.pool, id);
  assert.equal((await consultar(`/tickets/${confirmado.ticketId}`)).status, 'refunded');
  assert.equal((await consultar(`/tickets/${pendente.ticketId}`)).status, 'cancelled');
});
