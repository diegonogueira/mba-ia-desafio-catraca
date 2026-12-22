import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type AppDeTeste, iniciarApp } from '../apoio/app.ts';

let t: AppDeTeste;
before(async () => {
  t = await iniciarApp();
});
after(() => t.encerrar());

test('F05-CA-02: sem chave ou com chave errada, 401 também em rota desconhecida', async () => {
  for (const headers of [{}, { 'x-api-key': '' }, { 'x-api-key': 'errada' }]) {
    const resposta = await t.app.inject({ method: 'GET', url: '/api/partner/nada', headers });
    assert.equal(resposta.statusCode, 401);
    assert.deepEqual(resposta.json(), { error: 'unauthorized' });
  }
});
