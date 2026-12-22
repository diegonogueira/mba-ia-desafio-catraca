import { buildApp } from './app.ts';
import { migrar } from './db/migrar.ts';
import { criarPool } from './db/pool.ts';
import { semear } from './db/seed.ts';
import { CONEXOES_LIQUIDACAO } from './pagamento/liquidacao.ts';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL não definida');

const pool = criarPool(url);
const poolLiquidacao = criarPool(url, CONEXOES_LIQUIDACAO);
await migrar(pool);
await semear(pool);

const app = await buildApp({ pool, poolLiquidacao, logger: true });
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) });

async function encerrar(): Promise<void> {
  // Nesta ordem: fechar o app espera as requisições e a liquidação em andamento.
  await app.close();
  await Promise.all([pool.end(), poolLiquidacao.end()]);
}

for (const sinal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(sinal, () => {
    encerrar().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  });
}
