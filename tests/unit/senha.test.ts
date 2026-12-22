import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conferirSenha, gerarHash } from '../../src/auth/senha.ts';

test('hash tem sal próprio, não contém a senha e só confere com ela', async () => {
  const [a, b] = await Promise.all([gerarHash('segredo'), gerarHash('segredo')]);
  assert.notEqual(a, b);
  assert.ok(!a.includes('segredo'));
  assert.equal(await conferirSenha('segredo', a), true);
  assert.equal(await conferirSenha('Segredo', a), false);
});
