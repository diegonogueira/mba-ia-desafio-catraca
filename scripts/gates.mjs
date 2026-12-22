// Executa os gates em paralelo dentro do container e falha se qualquer um falhar.
import { spawn } from 'node:child_process';
import { setTimeout as esperar } from 'node:timers/promises';
import pg from 'pg';

async function esperarBanco() {
  const limite = Date.now() + 60_000;
  for (;;) {
    const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
    cliente.on('error', () => {});
    try {
      await cliente.connect();
      await cliente.end();
      return;
    } catch (erro) {
      if (Date.now() > limite) throw new Error(`o Postgres dos gates não respondeu em 60 s: ${erro.message}`);
      await esperar(100);
    }
  }
}

function executar(comando, argumentos) {
  return new Promise((resolve) => {
    let saida = '';
    const processo = spawn(comando, argumentos, { stdio: ['ignore', 'pipe', 'pipe'] });
    const juntar = (parte) => {
      saida += parte;
    };
    processo.stdout.setEncoding('utf8').on('data', juntar);
    processo.stderr.setEncoding('utf8').on('data', juntar);
    processo.on('error', (erro) => resolve({ codigo: 1, saida: `${saida}${erro.message}\n` }));
    processo.on('close', (codigo) => resolve({ codigo: codigo ?? 1, saida }));
  });
}

const gates = {
  tipos: () => executar('node_modules/.bin/tsc', ['--noEmit']),
  lint: () => executar('node_modules/.bin/biome', ['ci', '--colors=off', '.']),
  documentos: () => executar('node', ['scripts/conferir-docs.mjs']),
  testes: async () => {
    await esperarBanco();
    return executar('node', ['--test', '--test-reporter=spec', 'tests/**/*.test.ts']);
  },
};

const resultados = await Promise.all(
  Object.entries(gates).map(async ([nome, rodar]) => {
    const inicio = Date.now();
    const { codigo, saida } = await rodar().catch((erro) => ({ codigo: 1, saida: `${erro.message}\n` }));
    const segundos = ((Date.now() - inicio) / 1000).toFixed(1);
    console.log(`\n=== ${nome} ===\n${saida.trimEnd()}`);
    return { nome, codigo, segundos };
  }),
);

console.log('\n=== resumo ===');
for (const { nome, codigo, segundos } of resultados) {
  console.log(`${codigo === 0 ? 'OK   ' : 'FALHA'} ${nome} (${segundos} s)`);
}
process.exit(resultados.every((r) => r.codigo === 0) ? 0 : 1);
