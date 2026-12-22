import { buildApp } from './app.ts';
import { migrar } from './db/migrar.ts';
import { criarPool } from './db/pool.ts';
import { semear } from './db/seed.ts';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL não definida');

const pool = criarPool(url);
await migrar(pool);
await semear(pool);

const app = await buildApp({ pool, logger: true });
app.addHook('onClose', () => pool.end());
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) });

for (const sinal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(sinal, () => {
    app.close().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  });
}
