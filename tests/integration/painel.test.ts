// Cada passo usa a rota de verdade da outra feature. No banco, os testes só adiantam a resposta do gateway.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type AppDeTeste, abrir, entrar, enviar, iniciarApp, SEED } from '../apoio/app.ts';
import { camposEvento, criarPublicado, criarRascunho } from '../apoio/eventos.ts';
import {
  APROVADO,
  APROVADO_LENTO,
  comprar as comprarNaVitrine,
  RECUSADO,
  RECUSADO_LENTO,
  responderGateway,
} from '../apoio/ingressos.ts';

const ROTULOS = ['Confirmados', 'Pendentes', 'Check-ins', 'Vagas disponíveis', 'Receita', 'Estornados'];

let t: AppDeTeste;
let organizador: string;
let participante: string;
before(async () => {
  t = await iniciarApp();
  [organizador, participante] = await Promise.all([entrar(t.app, SEED.organizadorA), entrar(t.app, SEED.participante)]);
});
after(() => t.encerrar());

const gestao = (id: string) => `/organizador/eventos/${id}`;

/** Os seis números, na ordem do brief. Cada rótulo precisa aparecer uma vez só na página. */
function numeros(corpo: string): string {
  const texto = corpo.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const achados = [...texto.matchAll(new RegExp(`(${ROTULOS.join('|')})(?:: (R\\$ [\\d.,]+|\\d+))?`, 'g'))];
  assert.deepEqual(
    achados.map((a) => a[1]),
    ROTULOS,
  );
  return achados.map((a) => a[2]).join(' / ');
}
async function painel(id: string): Promise<string> {
  const resposta = await abrir(t.app, gestao(id), organizador);
  assert.equal(resposta.statusCode, 200);
  return numeros(resposta.body);
}

async function comprarNaApi(id: string, cardNumber = APROVADO): Promise<string> {
  const resposta = await t.app.inject({
    method: 'POST',
    url: `/api/partner/events/${id}/purchases`,
    headers: { 'x-api-key': process.env.PARTNER_API_KEY ?? '' },
    payload: { buyerEmail: 'parceiro@example.com', cardNumber },
  });
  assert.equal(resposta.statusCode, 202);
  return resposta.json().code;
}
async function comprar(id: string, cartao = APROVADO): Promise<void> {
  assert.equal((await comprarNaVitrine(t.app, id, participante, cartao)).statusCode, 302);
}
async function editar(id: string, mudancas: Record<string, string>): Promise<void> {
  const resposta = await enviar(t.app, `${gestao(id)}/editar`, camposEvento(mudancas), organizador);
  assert.equal(resposta.statusCode, 302);
}
async function cancelar(id: string): Promise<void> {
  assert.equal((await enviar(t.app, `${gestao(id)}/cancelar`, {}, organizador)).statusCode, 302);
}
/** Mensagem e painel da própria resposta do check-in. */
async function checkin(id: string, codigo: string): Promise<[string | undefined, string]> {
  const { body } = await enviar(t.app, `${gestao(id)}/checkin`, { codigo }, organizador);
  return [body.match(/role="status"><strong>(.*?)</)?.[1], numeros(body)];
}

test('F07-CA-01: sem vendas, tudo zerado e vagas igual à lotação, em rascunho e em publicado', async () => {
  const id = await criarRascunho(t.app, organizador);
  assert.equal(await painel(id), '0 / 0 / 0 / 2 / R$ 0,00 / 0');
  await enviar(t.app, `${gestao(id)}/publicar`, {}, organizador);
  assert.equal(await painel(id), '0 / 0 / 0 / 2 / R$ 0,00 / 0');
});

test('o painel é a primeira seção da página', async () => {
  const id = await criarRascunho(t.app, organizador);
  const { body } = await abrir(t.app, gestao(id), organizador);
  assert.equal(body.match(/<h2>(.*?)<\/h2>/)?.[1], 'Painel');
});

test('F07-CA-02: ninguém além do dono vê os números, nem pela resposta do check-in', async () => {
  const id = await criarPublicado(t.app, organizador);
  await comprar(id);
  const organizadorB = await entrar(t.app, SEED.organizadorB);
  for (const [cookie, status] of [
    [organizadorB, 404],
    [participante, 403],
    ['', 302],
  ] as const) {
    for (const resposta of [
      await abrir(t.app, gestao(id), cookie),
      await enviar(t.app, `${gestao(id)}/checkin`, { codigo: 'ZZZZZZZZ' }, cookie),
    ]) {
      assert.equal(resposta.statusCode, status);
      for (const rotulo of [...ROTULOS, 'R$']) assert.ok(!resposta.body.includes(rotulo), `${status}: ${rotulo}`);
    }
  }
});

test('X-F02-F07-01: mudar a lotação muda só as vagas disponíveis', async () => {
  const id = await criarPublicado(t.app, organizador, { lotacao: '3' });
  await comprar(id);
  await responderGateway(t.pool, id);
  assert.equal(await painel(id), '1 / 0 / 0 / 2 / R$ 100,00 / 0');
  await editar(id, { lotacao: '5' });
  assert.equal(await painel(id), '1 / 0 / 0 / 4 / R$ 100,00 / 0');
  await editar(id, { lotacao: '1' });
  assert.equal(await painel(id), '1 / 0 / 0 / 0 / R$ 100,00 / 0');
});

test('X-F03-F07-01, X-F05-F07-01: vitrine e API contam igual; pendente e recusado não entram na receita', async () => {
  for (const vender of [comprar, comprarNaApi]) {
    const id = await criarPublicado(t.app, organizador, { lotacao: '4' });
    await vender(id);
    await vender(id, RECUSADO);
    assert.equal(await painel(id), '0 / 2 / 0 / 2 / R$ 0,00 / 0');
    await responderGateway(t.pool, id);
    assert.equal(await painel(id), '1 / 0 / 0 / 3 / R$ 100,00 / 0');

    await editar(id, { lotacao: '4', preco: '150,50' });
    assert.equal(await painel(id), '1 / 0 / 0 / 3 / R$ 100,00 / 0', 'o preço novo não muda a venda antiga');
    await vender(id);
    await responderGateway(t.pool, id);
    assert.equal(await painel(id), '2 / 0 / 0 / 2 / R$ 250,50 / 0');
  }
});

test('receita acima de 32 bits', async () => {
  const id = await criarPublicado(t.app, organizador, { preco: '21.474.836,47' });
  await comprar(id);
  await comprarNaApi(id);
  await responderGateway(t.pool, id);
  assert.equal(await painel(id), '2 / 0 / 0 / 0 / R$ 42.949.672,94 / 0');
});

test('as vendas de um evento não aparecem no painel de outro', async () => {
  const [um, outro] = [await criarPublicado(t.app, organizador), await criarPublicado(t.app, organizador)];
  await comprar(um);
  assert.equal(await painel(outro), '0 / 0 / 0 / 2 / R$ 0,00 / 0');
});

test('página aberta durante o cancelamento mostra os números de antes ou de depois, nunca uma mistura', async () => {
  const antes = '2 / 1 / 0 / 2 / R$ 200,00 / 0';
  const depois = '0 / 0 / 0 / 0 / R$ 0,00 / 2';
  for (let rodada = 0; rodada < 5; rodada++) {
    const id = await criarPublicado(t.app, organizador, { lotacao: '5' });
    await comprar(id);
    await comprarNaApi(id);
    await responderGateway(t.pool, id);
    await comprarNaApi(id, APROVADO_LENTO);
    assert.equal(await painel(id), antes);
    const cancelamento = cancelar(id);
    const lidos = await Promise.all(Array.from({ length: 30 }, () => painel(id)));
    await cancelamento;
    for (const lido of lidos) assert.ok([antes, depois].includes(lido), lido);
    assert.equal(await painel(id), depois);
  }
});

test('X-F04-F07-01, X-F06-F07-01: os seis números a cada passo, da primeira venda ao cancelamento', async () => {
  const id = await criarPublicado(t.app, organizador);
  assert.equal(await painel(id), '0 / 0 / 0 / 2 / R$ 0,00 / 0');

  await comprar(id);
  assert.equal(await painel(id), '0 / 1 / 0 / 1 / R$ 0,00 / 0');
  await responderGateway(t.pool, id);
  assert.equal(await painel(id), '1 / 0 / 0 / 1 / R$ 100,00 / 0');

  const recusado = await comprarNaApi(id, RECUSADO_LENTO);
  assert.equal(await painel(id), '1 / 1 / 0 / 0 / R$ 100,00 / 0');
  await responderGateway(t.pool, id);
  assert.equal(await painel(id), '1 / 0 / 0 / 1 / R$ 100,00 / 0');

  const codigo = await comprarNaApi(id);
  await responderGateway(t.pool, id);
  assert.equal(await painel(id), '2 / 0 / 0 / 0 / R$ 200,00 / 0');

  await editar(id, { lotacao: '4', preco: '150,00' });
  assert.equal(await painel(id), '2 / 0 / 0 / 2 / R$ 200,00 / 0');
  await comprar(id);
  await responderGateway(t.pool, id);
  assert.equal(await painel(id), '3 / 0 / 0 / 1 / R$ 350,00 / 0');

  // A resposta do check-in já traz o número novo.
  const comEntrada = '3 / 0 / 1 / 1 / R$ 350,00 / 0';
  assert.deepEqual(await checkin(id, codigo), ['Entrada liberada', comEntrada]);
  assert.deepEqual(await checkin(id, codigo), ['Ingresso já utilizado', comEntrada]);
  assert.deepEqual(await checkin(id, recusado), ['Ingresso não confirmado', comEntrada]);
  assert.deepEqual(await checkin(id, 'ZZZZZZZZ'), ['Ingresso inválido para este evento', comEntrada]);

  await comprarNaApi(id, APROVADO_LENTO);
  assert.equal(await painel(id), '3 / 1 / 1 / 0 / R$ 350,00 / 0');

  const cancelado = '0 / 0 / 0 / 0 / R$ 0,00 / 3';
  await cancelar(id);
  assert.equal(await painel(id), cancelado);
  await responderGateway(t.pool, id);
  assert.equal(await painel(id), cancelado, 'a resposta tardia do gateway não muda nada');
  assert.deepEqual(await checkin(id, codigo), ['Evento cancelado', cancelado]);
});
