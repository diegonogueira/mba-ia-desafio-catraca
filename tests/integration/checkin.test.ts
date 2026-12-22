import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type pg from 'pg';
import { fazerCheckin } from '../../src/checkin/servico.ts';
import { emTransacao } from '../../src/db/tx.ts';
import { travarEvento } from '../../src/eventos/repo.ts';
import { criarIngresso } from '../../src/ingressos/repo.ts';
import { type AppDeTeste, abrir, entrar, enviar, iniciarApp, SEED } from '../apoio/app.ts';
import { esperarFilaDaTrava } from '../apoio/banco.ts';
import { criarPublicado, criarRascunho } from '../apoio/eventos.ts';
import { APROVADO, comprar, criarParticipante, ingressosDo, RECUSADO, responderGateway } from '../apoio/ingressos.ts';

const INVALIDO = 'Ingresso inválido para este evento';
const CANCELADO = 'Evento cancelado';
const NAO_CONFIRMADO = 'Ingresso não confirmado';
const UTILIZADO = 'Ingresso já utilizado';
const LIBERADA = 'Entrada liberada';
const MENSAGENS = [INVALIDO, CANCELADO, NAO_CONFIRMADO, UTILIZADO, LIBERADA];

let t: AppDeTeste;
let organizador: string;
let participante: string;
before(async () => {
  t = await iniciarApp();
  [organizador, participante] = await Promise.all([entrar(t.app, SEED.organizadorA), entrar(t.app, SEED.participante)]);
});
after(() => t.encerrar());

const postar = (id: string, codigo: string, cookie = organizador) =>
  enviar(t.app, `/organizador/eventos/${id}/checkin`, { codigo }, cookie);

/** Faz o check-in pela tela e devolve a mensagem, que precisa ser a única das cinco na página. */
async function checkin(id: string, codigo: string): Promise<string> {
  const resposta = await postar(id, codigo);
  assert.equal(resposta.statusCode, 200);
  const status = [...resposta.body.matchAll(/role="status"[^>]*>(.*?)<\/p>/gs)];
  assert.equal(status.length, 1);
  const mensagem = String(status[0]?.[1]).replace(/<[^>]+>/g, '');
  assert.deepEqual(
    MENSAGENS.filter((m) => resposta.body.includes(m)),
    [mensagem],
  );
  return mensagem;
}

/** Evento publicado com um ingresso para cada cartão, já respondidos pelo gateway. */
async function eventoCom(...cartoes: string[]): Promise<{ id: string; codigos: string[] }> {
  const id = await criarPublicado(t.app, organizador, { lotacao: '10' });
  for (const cartao of cartoes) await comprar(t.app, id, participante, cartao);
  await responderGateway(t.pool, id);
  return { id, codigos: (await ingressosDo(t.pool, id)).map((i) => i.codigo) };
}

async function eventoConfirmado(): Promise<{ id: string; codigo: string }> {
  const { id, codigos } = await eventoCom(APROVADO);
  return { id, codigo: String(codigos[0]) };
}

/** O efeito do cancelamento (F04), escrito direto no banco. Chame com o evento travado. */
async function cancelar(tx: pg.PoolClient, id: string): Promise<void> {
  await tx.query(`UPDATE eventos SET status = 'cancelado' WHERE id = $1`, [id]);
  await tx.query(
    `UPDATE ingressos SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END
     WHERE evento_id = $1 AND status IN ('pending', 'confirmed')`,
    [id],
  );
}

const cancelarEvento = (id: string) =>
  emTransacao(t.pool, async (tx) => {
    await travarEvento(tx, id);
    await cancelar(tx, id);
  });

const marca = async (id: string) => (await ingressosDo(t.pool, id))[0].checked_in_at;

test('F06-CA-01: código inexistente, vazio, ausente ou fora do formato é inválido', async () => {
  const { id } = await eventoConfirmado();
  for (const codigo of ['ZZZZZZZZ', '', '   ', 'curto', `' OR 1=1 --`, '\0', 'A'.repeat(5000)]) {
    assert.equal(await checkin(id, codigo), INVALIDO, JSON.stringify(codigo.slice(0, 20)));
  }
  const semCampo = await enviar(t.app, `/organizador/eventos/${id}/checkin`, {}, organizador);
  assert.equal(semCampo.statusCode, 200);
  assert.ok(semCampo.body.includes(INVALIDO));
  assert.equal(await marca(id), null);
});

test('F06-CA-01, X-F02-F06-01: código válido de um evento é inválido em outro e continua utilizável no seu', async () => {
  const [um, outro] = await Promise.all([eventoConfirmado(), eventoConfirmado()]);
  assert.equal(await checkin(outro.id, um.codigo), INVALIDO);
  assert.equal(await checkin(um.id, um.codigo), LIBERADA);
  assert.equal(await checkin(outro.id, um.codigo), INVALIDO, 'já utilizado no evento dele');
});

test('F06-CA-02, X-F03-F06-01: pendente e recusado não entram; o código de Meus ingressos libera após a confirmação', async () => {
  const id = await criarPublicado(t.app, organizador);
  const comprador = await criarParticipante(t.app);
  await comprar(t.app, id, comprador, APROVADO);
  const codigo = String((await abrir(t.app, '/meus-ingressos', comprador)).body.match(/<td>([A-Z2-9]{8})<\/td>/)?.[1]);
  assert.equal(await checkin(id, codigo), NAO_CONFIRMADO);
  assert.equal(await marca(id), null);
  await responderGateway(t.pool, id);
  assert.equal(await checkin(id, codigo), LIBERADA);

  const recusado = await eventoCom(RECUSADO);
  assert.equal(await checkin(recusado.id, String(recusado.codigos[0])), NAO_CONFIRMADO);
  assert.equal(await marca(recusado.id), null);
});

test('F06-CA-03: libera uma vez; depois, já utilizado, sem mudar a marca nem o status', async () => {
  const { id, codigo } = await eventoConfirmado();
  assert.equal(await checkin(id, codigo), LIBERADA);
  const [antes] = await ingressosDo(t.pool, id);
  assert.ok(antes.checked_in_at);
  assert.equal(antes.status, 'confirmed');
  assert.equal(await checkin(id, codigo), UTILIZADO);
  assert.deepEqual(await ingressosDo(t.pool, id), [antes]);
});

test('o código é aceito em minúsculas e com espaços em volta', async () => {
  const { id, codigo } = await eventoConfirmado();
  assert.equal(await checkin(id, `  ${codigo.toLowerCase()}\t`), LIBERADA);
});

test('ingresso vendido pela API, sem participante, passa pelo check-in', async () => {
  const id = await criarPublicado(t.app, organizador);
  const { codigo } = await emTransacao(t.pool, (tx) =>
    criarIngresso(tx, {
      eventoId: id,
      participanteId: null,
      compradorEmail: 'cliente@parceiro.test',
      canal: 'api',
      precoPagoCentavos: 100,
    }),
  );
  await t.pool.query(`UPDATE ingressos SET status = 'confirmed' WHERE evento_id = $1`, [id]);
  assert.equal(await checkin(id, codigo), LIBERADA);
});

test('R10: em evento cancelado, código de outro evento segue inválido e os do evento dão Evento cancelado', async () => {
  const outro = await eventoConfirmado();
  const { id, codigos } = await eventoCom(APROVADO, APROVADO, RECUSADO);
  const [usado, estornado, recusado] = codigos.map(String);
  await comprar(t.app, id, participante, APROVADO);
  const pendente = (await ingressosDo(t.pool, id)).at(-1).codigo;
  assert.equal(await checkin(id, String(usado)), LIBERADA);
  await cancelarEvento(id);
  const antes = await ingressosDo(t.pool, id);
  assert.deepEqual(
    antes.map((i) => i.status),
    ['refunded', 'refunded', 'declined', 'cancelled'],
  );

  assert.equal(await checkin(id, outro.codigo), INVALIDO);
  assert.equal(await checkin(id, 'ZZZZZZZZ'), INVALIDO);
  for (const codigo of [usado, estornado, recusado, pendente]) assert.equal(await checkin(id, codigo), CANCELADO);
  assert.deepEqual(await ingressosDo(t.pool, id), antes);
});

test('o campo aparece em rascunho, publicado e cancelado, e a página aberta não traz resposta de check-in', async () => {
  const rascunho = await criarRascunho(t.app, organizador);
  const { id: publicado } = await eventoConfirmado();
  const { id: cancelado } = await eventoConfirmado();
  await cancelarEvento(cancelado);
  for (const id of [rascunho, publicado, cancelado]) {
    const { body } = await abrir(t.app, `/organizador/eventos/${id}`, organizador);
    assert.match(body, /<input [^>]*name="codigo"/);
    assert.doesNotMatch(body, /role="status"/);
    // O cancelado traz o aviso de F04, que usa o mesmo texto.
    const esperadas = id === cancelado ? [CANCELADO] : [];
    assert.deepEqual(
      MENSAGENS.filter((mensagem) => body.includes(mensagem)),
      esperadas,
    );
  }
  assert.equal(await checkin(rascunho, 'ZZZZZZZZ'), INVALIDO);
});

test('F06-CA-03: 10 tentativas simultâneas com o mesmo código liberam uma entrada, em 10 eventos', async () => {
  const eventos = await Promise.all(Array.from({ length: 10 }, eventoConfirmado));
  await Promise.all(
    eventos.map(async ({ id, codigo }) => {
      const mensagens = await Promise.all(Array.from({ length: 10 }, () => checkin(id, codigo)));
      assert.deepEqual(mensagens.sort(), [LIBERADA, ...Array(9).fill(UTILIZADO)]);
    }),
  );
});

test('todas as tentativas paradas na trava: só uma libera', async () => {
  const { id, codigo } = await eventoConfirmado();
  const tentativas = await emTransacao(t.pool, async (tx) => {
    await travarEvento(tx, id);
    const lista = Array.from({ length: 5 }, () => checkin(id, codigo));
    await esperarFilaDaTrava(t.pool, 5);
    return { lista };
  });
  assert.deepEqual((await Promise.all(tentativas.lista)).sort(), [LIBERADA, ...Array(4).fill(UTILIZADO)]);
});

test('check-in que espera a liquidação decide pelo status que ela gravou', async () => {
  const id = await criarPublicado(t.app, organizador);
  await comprar(t.app, id, participante);
  const { codigo } = (await ingressosDo(t.pool, id))[0];
  const { tentativa } = await emTransacao(t.pool, async (tx) => {
    await travarEvento(tx, id);
    const tentativa = checkin(id, codigo);
    await esperarFilaDaTrava(t.pool);
    await tx.query(`UPDATE ingressos SET status = 'confirmed' WHERE evento_id = $1`, [id]);
    return { tentativa };
  });
  assert.equal(await tentativa, LIBERADA);
});

test('check-ins simultâneos com a liquidação real: cada resposta condiz com o que ficou gravado', async () => {
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      const id = await criarPublicado(t.app, organizador);
      await comprar(t.app, id, participante);
      const { codigo } = (await ingressosDo(t.pool, id))[0];
      const [, ...mensagens] = await Promise.all([
        responderGateway(t.pool, id),
        ...Array.from({ length: 6 }, () => checkin(id, codigo)),
      ]);
      const liberadas = mensagens.filter((m) => m === LIBERADA).length;
      for (const m of mensagens) assert.ok([NAO_CONFIRMADO, LIBERADA, UTILIZADO].includes(String(m)), String(m));
      assert.equal(liberadas, (await marca(id)) ? 1 : 0);
      assert.equal(await checkin(id, codigo), liberadas ? UTILIZADO : LIBERADA);
    }),
  );
});

test('check-in que espera o cancelamento não libera, e a página já mostra o evento cancelado', async () => {
  const { id, codigo } = await eventoConfirmado();
  const { tentativa } = await emTransacao(t.pool, async (tx) => {
    await travarEvento(tx, id);
    const tentativa = postar(id, codigo);
    await esperarFilaDaTrava(t.pool);
    await cancelar(tx, id);
    return { tentativa };
  });
  const { statusCode, body } = await tentativa;
  assert.equal(statusCode, 200);
  assert.ok(body.includes(CANCELADO));
  assert.match(body, /Estado: Cancelado/);
  assert.equal(await marca(id), null);
});

test('check-in e cancelamento simultâneos: só há marca se a entrada foi liberada', async () => {
  await Promise.all(
    Array.from({ length: 10 }, async () => {
      const { id, codigo } = await eventoConfirmado();
      const [mensagem] = await Promise.all([postar(id, codigo), cancelarEvento(id)]);
      const liberada = mensagem.body.includes(LIBERADA);
      assert.ok(liberada || mensagem.body.includes(CANCELADO));
      assert.equal(Boolean(await marca(id)), liberada);
      assert.equal(await checkin(id, codigo), CANCELADO);
    }),
  );
});

test('X-F01-F06-01: organizador B, participante e visitante não fazem check-in em evento de A', async () => {
  const { id, codigo } = await eventoConfirmado();
  const deB = await postar(id, codigo, await entrar(t.app, SEED.organizadorB));
  assert.equal(deB.statusCode, 404);
  assert.doesNotMatch(deB.body, /Praça Central|role="status"/);
  assert.equal((await postar(id, codigo, participante)).statusCode, 403);
  const visitante = await postar(id, codigo, '');
  assert.equal(visitante.statusCode, 302);
  assert.equal(visitante.headers.location, '/entrar');
  assert.equal((await postar('evt_naoexiste', codigo)).statusCode, 404);
  assert.equal(await fazerCheckin(t.pool, id, '999999', codigo), null, 'o serviço também confere o dono');
  assert.equal(await marca(id), null);
  assert.equal(await checkin(id, codigo), LIBERADA);
});
