#!/usr/bin/env node
// Passos 2 a 16 do fluxo do avaliador, por HTTP, contra o produto no ar e com os atrasos reais do gateway.
// Uso: WEB=http://localhost:8377 node scripts/fluxo-avaliador.mjs   (leva pouco mais de 1 minuto)
// Só usa o Node. Os passos 1, 17 e 18 (ambiente e documentos) ficam fora.
const WEB = process.env.WEB ?? `http://localhost:${process.env.CATRACA_PORT ?? 8377}`;
const KEY = process.env.KEY ?? 'catraca-parceiro-local';
const RODADA = Date.now().toString(36);

let falhas = 0;
let verificacoes = 0;
function conferir(passo, descricao, ok, obtido = '') {
  verificacoes++;
  if (!ok) falhas++;
  console.log(`${ok ? 'ok   ' : 'FALHA'} [${passo}] ${descricao}${ok ? '' : ` | obtido: ${JSON.stringify(obtido)}`}`);
}
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function ate(prazoMs, ler, aceito) {
  const limite = Date.now() + prazoMs;
  for (;;) {
    const valor = await ler();
    if (aceito(valor) || Date.now() > limite) return valor;
    await dormir(150);
  }
}

class Navegador {
  #cookies = new Map();
  async pedir(caminho, campos) {
    const resposta = await fetch(WEB + caminho, {
      method: campos ? 'POST' : 'GET',
      redirect: 'manual',
      headers: {
        cookie: [...this.#cookies].map(([n, v]) => `${n}=${v}`).join('; '),
        ...(campos && { origin: WEB, 'content-type': 'application/x-www-form-urlencoded' }),
      },
      body: campos && new URLSearchParams(campos).toString(),
    });
    for (const linha of resposta.headers.getSetCookie()) {
      const [, nome, valor] = linha.match(/^([^=]+)=([^;]*)/);
      if (valor) this.#cookies.set(nome, valor);
      else this.#cookies.delete(nome);
    }
    const html = await resposta.text();
    const texto = html
      .replace(/<style>[\s\S]*?<\/style>/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');
    return { status: resposta.status, destino: resposta.headers.get('location'), html, texto };
  }
  async entrar(email, senha) {
    const r = await this.pedir('/entrar', { email, senha });
    if (r.status !== 302) throw new Error(`login de ${email} respondeu ${r.status}`);
    return this;
  }
}

async function api(caminho, corpo, chave = KEY) {
  const resposta = await fetch(`${WEB}/api/partner${caminho}`, {
    method: corpo === undefined ? 'GET' : 'POST',
    headers: {
      ...(chave && { 'x-api-key': chave }),
      ...(corpo !== undefined && { 'content-type': 'application/json' }),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  return { status: resposta.status, corpo: await resposta.json() };
}
const comprarApi = (evento, final, email = 'parceiro@example.com') =>
  api(`/events/${evento}/purchases`, { buyerEmail: email, cardNumber: `400000000000${final}` });
const ingresso = async (id) => (await api(`/tickets/${id}`)).corpo;
const naLista = async (id) => (await api('/events')).corpo.find((e) => e.id === id);
const confirmar = (id) =>
  ate(
    5_000,
    () => ingresso(id),
    (t) => t.status === 'confirmed',
  );

const dia = (dias) => new Date(Date.now() + (dias * 24 - 3) * 3_600_000).toISOString().slice(0, 16);
const dados = (nome, lotacao, preco, inicio = dia(31)) => ({ nome, inicio, local: `Local ${nome}`, lotacao, preco });

async function criar(org, campos) {
  const r = await org.pedir('/organizador/eventos', campos);
  const id = r.destino?.match(/\/organizador\/eventos\/([^/]+)$/)?.[1];
  if (!id) throw new Error(`criar ${campos.nome} respondeu ${r.status}`);
  return id;
}
async function criarPublicado(org, campos) {
  const id = await criar(org, campos);
  await org.pedir(`/organizador/eventos/${id}/publicar`, {});
  return id;
}
const gestao = (id) => `/organizador/eventos/${id}`;

const ROTULOS = ['Confirmados', 'Pendentes', 'Check-ins', 'Vagas disponíveis', 'Receita', 'Estornados'];
function painel(texto) {
  return ROTULOS.map((r) => texto.match(new RegExp(`${r}:? (R\\$ [\\d.,]+|\\d+)`))?.[1] ?? '?').join(' / ');
}
async function conferirPainel(passo, org, id, esperado, prazo = 0) {
  const obtido = await ate(
    prazo,
    async () => painel((await org.pedir(gestao(id))).texto),
    (p) => p === esperado,
  );
  conferir(passo, `painel ${esperado}`, obtido === esperado, obtido);
}
const MENSAGENS = [
  'Ingresso inválido para este evento',
  'Ingresso não confirmado',
  'Ingresso já utilizado',
  'Entrada liberada',
  'Evento cancelado',
];
async function conferirCheckin(passo, org, id, codigo, esperada) {
  const { html } = await org.pedir(`${gestao(id)}/checkin`, { codigo });
  const status = html.match(/role="status"[^>]*>([\s\S]*?)<\//)?.[1] ?? '';
  const obtida = MENSAGENS.filter((m) => status.includes(m));
  conferir(passo, `check-in: ${esperada}`, obtida.length === 1 && obtida[0] === esperada, status);
}

const A = await new Navegador().entrar('organizador.a@catraca.test', 'organizador-a-123');
const B = await new Navegador().entrar('organizador.b@catraca.test', 'organizador-b-123');
const seed = await new Navegador().entrar('participante@catraca.test', 'participante-123');
const visitante = new Navegador();

async function fluxoE1() {
  const nome = `E1-${RODADA}`;
  const E1 = await criar(A, dados(nome, '2', '100,00'));
  conferir(2, 'rascunho fora da vitrine', !(await visitante.pedir('/')).texto.includes(nome));
  conferir(2, 'rascunho fora da API', !(await naLista(E1)));

  const ontem = await A.pedir('/organizador/eventos', dados(`ontem-${RODADA}`, '2', '100,00', dia(-1)));
  const lista = await A.pedir('/organizador');
  conferir(
    3,
    'data de ontem rejeitada',
    ontem.status === 422 && !lista.texto.includes(`ontem-${RODADA}`),
    ontem.status,
  );

  await A.pedir(`${gestao(E1)}/publicar`, {});
  conferir(4, 'publicado na vitrine', (await visitante.pedir('/')).texto.includes(nome));
  const item = await naLista(E1);
  conferir(4, 'na API com 2 vagas e 10000', item?.availableSeats === 2 && item?.priceCents === 10000, item);
  conferir(
    4,
    'campos do contrato',
    Object.keys(item).sort().join() === 'availableSeats,id,name,priceCents,startsAt',
    item,
  );
  conferir(
    4,
    'startsAt ISO com deslocamento',
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d-03:00$/.test(item.startsAt),
    item.startsAt,
  );

  const P = new Navegador();
  await P.pedir('/cadastro', { nome: 'Nova', email: `nova-${RODADA}@example.com`, senha: 'segredo-123' });
  await P.pedir(`/eventos/${E1}/comprar`, { cartao: '4000000000000001' });
  const linha = async () =>
    (await P.pedir('/meus-ingressos')).texto.match(
      new RegExp(`${nome} .*?(pendente|confirmado|recusado) ([A-Z0-9]{8})`),
    );
  const nasce = await linha();
  conferir(5, 'Meus ingressos mostra pendente', nasce?.[1] === 'pendente', nasce?.[0]);
  const depois = await ate(5_000, linha, (l) => l?.[1] === 'confirmado');
  conferir(5, 'confirmado em até 5 s', depois?.[1] === 'confirmado', depois?.[0]);
  const C1 = depois?.[2];

  const t2 = await comprarApi(E1, '0004', 't2@example.com');
  const passo6 = Date.now();
  const T2 = t2.corpo.ticketId;
  const C2 = t2.corpo.code;
  conferir(6, '202 pending', t2.status === 202 && t2.corpo.status === 'pending', t2);
  conferir(6, 'availableSeats 0', (await naLista(E1))?.availableSeats === 0);

  const sem = await comprarApi(E1, '0001');
  conferir(7, '409 sold_out', sem.status === 409 && sem.corpo.error === 'sold_out', sem);
  conferir(7, 'vitrine: Ingressos esgotados', (await P.pedir(`/eventos/${E1}`)).texto.includes('Ingressos esgotados'));
  const tentativa = await P.pedir(`/eventos/${E1}/comprar`, { cartao: '4000000000000001' });
  conferir(7, 'tentativa: Ingressos esgotados', tentativa.texto.includes('Ingressos esgotados'), tentativa.status);

  await dormir(passo6 + 45_000 - Date.now());
  conferir(8, 'T2 declined', (await ingresso(T2)).status === 'declined');
  conferir(8, 'availableSeats 1', (await naLista(E1))?.availableSeats === 1);
  const t3 = await comprarApi(E1, '0001');
  conferir(8, 'T3 confirmed em até 5 s', (await confirmar(t3.corpo.ticketId)).status === 'confirmed');

  const menor = await A.pedir(`${gestao(E1)}/editar`, dados(nome, '1', '100,00'));
  conferir(9, 'lotação 1 rejeitada', menor.status >= 400 && (await naLista(E1))?.availableSeats === 0, menor.status);
  const maior = await A.pedir(`${gestao(E1)}/editar`, dados(nome, '3', '150,00'));
  const editado = await naLista(E1);
  conferir(
    9,
    'lotação 3 e R$ 150,00 aceitos',
    editado?.availableSeats === 1 && editado?.priceCents === 15000,
    maior.status,
  );
  await confirmar((await comprarApi(E1, '0001')).corpo.ticketId);
  await conferirPainel(9, A, E1, '3 / 0 / 0 / 0 / R$ 350,00 / 0');

  await conferirCheckin(10, A, E1, C1, 'Entrada liberada');
  await conferirCheckin(10, A, E1, C1, 'Ingresso já utilizado');
  await conferirCheckin(10, A, E1, C2, 'Ingresso não confirmado');
  await conferirCheckin(10, A, E1, 'ZZZZZZZZ', 'Ingresso inválido para este evento');
  await conferirPainel(10, A, E1, '3 / 0 / 1 / 0 / R$ 350,00 / 0');

  const semDados = (r) => !r.texto.includes(nome) && !/Confirmados|Receita|R\$|Lotação/.test(r.texto);
  conferir(11, 'lista de B sem E1', !(await B.pedir('/organizador')).texto.includes(nome));
  for (const [quem, nav, status] of [
    ['B', B, 404],
    ['participante da seed', seed, 403],
    ['visitante', visitante, 302],
  ]) {
    const r = await nav.pedir(gestao(E1));
    conferir(11, `${quem} não vê E1 (${status})`, r.status === status && semDados(r), r.status);
  }
  const nomeE2 = `E2-${RODADA}`;
  await criarPublicado(B, dados(nomeE2, '1', '20,00'));
  const E2 = (await api('/events')).corpo.find((e) => e.name === nomeE2)?.id;
  const t = await comprarApi(E2, '0001');
  await conferirCheckin(11, A, E1, t.corpo.code, 'Ingresso inválido para este evento');
}

async function fluxoE3() {
  const nome = `E3-${RODADA}`;
  const E3 = await criarPublicado(A, dados(nome, '5', '50,00'));
  const t5 = await comprarApi(E3, '0003');
  const compraT5 = Date.now();
  const t6 = await comprarApi(E3, '0001');
  conferir(12, 'T6 confirmed', (await confirmar(t6.corpo.ticketId)).status === 'confirmed');
  conferir(12, 'T5 ainda pending', (await ingresso(t5.corpo.ticketId)).status === 'pending');
  const cancelar = await A.pedir(`${gestao(E3)}/cancelar`, {});
  conferir(12, 'cancelamento aceito', cancelar.status === 302, cancelar.status);

  conferir(13, 'fora da vitrine', !(await visitante.pedir('/')).texto.includes(nome));
  conferir(13, 'fora da API', !(await naLista(E3)));
  const compra = await comprarApi(E3, '0001');
  conferir(
    13,
    '404 event_not_available',
    compra.status === 404 && compra.corpo.error === 'event_not_available',
    compra,
  );
  const ler = async () => `${(await ingresso(t6.corpo.ticketId)).status} ${(await ingresso(t5.corpo.ticketId)).status}`;
  const status = await ate(10_000, ler, (s) => s === 'refunded cancelled');
  conferir(13, 'T6 refunded e T5 cancelled em até 10 s', status === 'refunded cancelled', status);
  const pagina = await A.pedir(gestao(E3));
  conferir(
    13,
    'gestão sem formulário de edição',
    pagina.status === 200 && !/action="[^"]*\/(editar|publicar)"/.test(pagina.html),
  );
  const editar = await A.pedir(`${gestao(E3)}/editar`, dados('Mudou', '9', '9,00'));
  conferir(13, 'edição direta recusada', editar.status === 409 && editar.texto.includes(nome), editar.status);

  await dormir(compraT5 + 45_000 - Date.now());
  conferir(14, 'T5 continua cancelled', (await ingresso(t5.corpo.ticketId)).status === 'cancelled');
  await conferirCheckin(14, A, E3, t6.corpo.code, 'Evento cancelado');
  await conferirPainel(14, A, E3, '0 / 0 / 0 / 0 / R$ 0,00 / 1');
}

async function rajada(nome) {
  const id = await criarPublicado(A, dados(`${nome}-${RODADA}`, '5', '10,00'));
  const respostas = await Promise.all(
    Array.from({ length: 30 }, (_, i) => comprarApi(id, '0001', `carga${i}@example.com`)),
  );
  const contar = (s, erro) => respostas.filter((r) => r.status === s && r.corpo.error === erro).length;
  const contagem = `${contar(202)}x202 ${contar(409, 'sold_out')}x409`;
  conferir(15, `${nome}: 30 compras simultâneas`, contagem === '5x202 25x409', contagem);
  await conferirPainel(15, A, id, '5 / 0 / 0 / 0 / R$ 50,00 / 0', 10_000);
}

async function erros() {
  const id = await criarPublicado(A, dados(`E6-${RODADA}`, '1', '10,00'));
  const valida = { buyerEmail: 'a@example.com', cardNumber: '4000000000000001' };
  for (const [quem, chave] of [
    ['sem chave', ''],
    ['chave errada', 'errada'],
  ]) {
    for (const [rota, corpo] of [['/events'], [`/events/${id}/purchases`, valida], ['/tickets/tkt_x']]) {
      const r = await api(rota, corpo, chave);
      conferir(
        16,
        `401 ${quem} em ${rota.replace(id, '{id}')}`,
        r.status === 401 && r.corpo.error === 'unauthorized',
        r,
      );
    }
  }
  const curto = await api(`/events/${id}/purchases`, { ...valida, cardNumber: '123' });
  conferir(16, '422 invalid_request', curto.status === 422 && curto.corpo.error === 'invalid_request', curto);
  const nada = await api('/tickets/nao-existe');
  conferir(16, '404 ticket_not_found', nada.status === 404 && nada.corpo.error === 'ticket_not_found', nada);
}

await Promise.all([fluxoE1(), fluxoE3(), erros()]);
await rajada('E4');
await rajada('E5');
console.log(`\n${verificacoes} verificações, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
