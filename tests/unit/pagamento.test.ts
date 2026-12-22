import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codigoValido, gerarCodigo } from '../../src/ingressos/codigo.ts';
import { vagasDisponiveis } from '../../src/ingressos/vagas.ts';
import { cartaoValido, lerEscala, simularCobranca } from '../../src/pagamento/gateway.ts';

test('F03-CA-07: resultado e faixa de atraso conforme o final do cartão', () => {
  const casos = [
    ['0001', 'aprovado', 2_000, 5_000],
    ['0002', 'recusado', 2_000, 5_000],
    ['0003', 'aprovado', 30_000, 40_000],
    ['0004', 'recusado', 30_000, 40_000],
    ['9999', 'recusado', 2_000, 5_000],
    ['1000', 'recusado', 2_000, 5_000],
  ] as const;
  for (const [final, resultado, minimo, maximo] of casos) {
    for (let i = 0; i < 200; i++) {
      const resposta = simularCobranca(`400000000000${final}`, 1);
      assert.equal(resposta.resultado, resultado, final);
      // O último segundo da faixa fica livre para o worker e para a recarga da página.
      assert.ok(resposta.atrasoMs > minimo && resposta.atrasoMs <= maximo - 1_000, `${final}: ${resposta.atrasoMs}`);
    }
  }
  assert.equal(simularCobranca('4000000000000003', 0).atrasoMs, 0);
});

test('a escala do atraso é 1 sem a variável, e valor inválido é erro', () => {
  assert.equal(lerEscala(), 1);
  assert.equal(lerEscala('0.01'), 0.01);
  for (const texto of ['', '-1', 'x', 'Infinity']) assert.throws(() => lerEscala(texto), /GATEWAY_ESCALA_ATRASO/);
});

test('F03-CA-06: cartão tem exatamente 16 dígitos ASCII', () => {
  assert.ok(cartaoValido('4000000000000001'));
  for (const valor of [
    '',
    '123',
    '400000000000001',
    '40000000000000001',
    '400000000000000a',
    '4000 0000 0000 0001',
    '4000000000000001\n',
    '٤٠٠٠٠٠٠٠٠٠٠٠٠٠٠١',
    4000000000000001,
    ['4000000000000001'],
    null,
    undefined,
  ]) {
    assert.equal(cartaoValido(valor), false, String(valor));
  }
});

test('código tem 8 caracteres, sem os que se confundem', () => {
  for (let i = 0; i < 500; i++) {
    const codigo = gerarCodigo();
    assert.match(codigo, /^[A-Z2-9]{8}$/);
    assert.doesNotMatch(codigo, /[0O1IL]/);
    assert.ok(codigoValido(codigo));
  }
  for (const texto of ['', 'ABCDEFG', 'ABCDEFGHJ', 'abcdefgh', 'ABCDEFG0', 'ABCDEFG\0'])
    assert.ok(!codigoValido(texto));
});

test('vagas disponíveis: lotação menos ocupadas, e zero em evento cancelado', () => {
  assert.equal(vagasDisponiveis({ status: 'publicado', lotacao: 5 }, 2), 3);
  assert.equal(vagasDisponiveis({ status: 'publicado', lotacao: 2 }, 3), 0);
  assert.equal(vagasDisponiveis({ status: 'cancelado', lotacao: 5 }, 0), 0);
});
