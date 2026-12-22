import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type AppDeTeste, entrar, enviar, iniciarApp, SEED } from '../apoio/app.ts';
import { camposEvento, criarPublicado } from '../apoio/eventos.ts';
import { APROVADO, comprar, ingressosDo } from '../apoio/ingressos.ts';

let t: AppDeTeste;
let endereco: string;
let organizador: string;
let participante: string;
before(async () => {
  t = await iniciarApp();
  endereco = await t.app.listen({ host: '127.0.0.1', port: 0 });
  [organizador, participante] = await Promise.all([entrar(t.app, SEED.organizadorA), entrar(t.app, SEED.participante)]);
});
after(() => t.encerrar());

/** Compra por HTTP real e devolve o status da resposta. */
async function comprarPorHttp(id: string): Promise<number> {
  const resposta = await fetch(`${endereco}/eventos/${id}/comprar`, {
    method: 'POST',
    redirect: 'manual',
    headers: { cookie: participante },
    body: new URLSearchParams({ cartao: APROVADO }),
  });
  await resposta.arrayBuffer();
  return resposta.status;
}

test('F03-CA-04: rajada de 30 compras para 5 vagas, em 20 eventos, vende exatamente 5 em cada', async () => {
  const eventos = await Promise.all(
    Array.from({ length: 20 }, () => criarPublicado(t.app, organizador, { lotacao: '5' })),
  );
  const vendas = await Promise.all(
    eventos.map(async (id) => {
      const respostas = await Promise.all(Array.from({ length: 30 }, () => comprarPorHttp(id)));
      const aceitas = respostas.filter((status) => status === 302).length;
      const esgotadas = respostas.filter((status) => status === 409).length;
      return { aceitas, esgotadas, gravadas: (await ingressosDo(t.pool, id)).length };
    }),
  );
  assert.deepEqual(vendas, Array(20).fill({ aceitas: 5, esgotadas: 25, gravadas: 5 }));
});

test('X-F02-F03-02: compras e redução de lotação simultâneas nunca deixam a lotação abaixo das vagas ocupadas', async () => {
  const rodadas = await Promise.all(
    Array.from({ length: 10 }, async () => {
      const id = await criarPublicado(t.app, organizador, { lotacao: '8' });
      const reduzir = () =>
        enviar(t.app, `/organizador/eventos/${id}/editar`, camposEvento({ lotacao: '3' }), organizador);
      const operacoes = Array.from({ length: 12 }, (_, i) =>
        i % 4 === 2 ? reduzir() : comprar(t.app, id, participante),
      );
      for (const { statusCode } of await Promise.all(operacoes)) assert.ok([302, 409, 422].includes(statusCode));
      const { rows } = await t.pool.query('SELECT lotacao FROM eventos WHERE id = $1', [id]);
      return { lotacao: rows[0].lotacao, vendidos: (await ingressosDo(t.pool, id)).length };
    }),
  );
  for (const { lotacao, vendidos } of rodadas)
    assert.ok(vendidos <= lotacao, `${vendidos} vendidos, lotação ${lotacao}`);
});
