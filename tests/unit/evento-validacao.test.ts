import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerInicio, lerPreco, paraValores, validarEvento } from '../../src/eventos/validacao.ts';
import { formatarData, formatarPreco } from '../../src/ui/formatos.ts';

const AGORA = new Date('2027-01-10T12:00:00-03:00');
const VALIDO = { nome: ' Show ', inicio: '2027-02-10T20:30', local: 'Praça', lotacao: '2', preco: '100,00' };

function errosCom(mudanca: Partial<typeof VALIDO>): string {
  return validarEvento({ ...VALIDO, ...mudanca }, AGORA).erros?.join(' ') ?? '';
}

test('evento válido vira dados tipados, e os dados voltam iguais ao formulário', () => {
  const { dados } = validarEvento(VALIDO, AGORA) as Extract<ReturnType<typeof validarEvento>, { dados: unknown }>;
  assert.deepEqual(dados, {
    nome: 'Show',
    inicio: new Date('2027-02-10T23:30:00Z'),
    local: 'Praça',
    lotacao: 2,
    precoCentavos: 10_000,
  });
  assert.deepEqual(paraValores(dados), { ...VALIDO, nome: 'Show' });
});

test('preço: formatos aceitos e recusados', () => {
  const aceitos: Record<string, number> = {
    '100': 10_000,
    '100,00': 10_000,
    '100.00': 10_000,
    '100,5': 10_050,
    '1.000': 100_000,
    '1.000,00': 100_000,
    '1.234.567,89': 123_456_789,
    '0,01': 1,
    ' 19.99 ': 1999,
  };
  for (const [texto, centavos] of Object.entries(aceitos)) assert.equal(lerPreco(texto), centavos, texto);
  for (const texto of ['', 'abc', '-1', '1,234', '1,000.00', '10.00,00', '0.500', '1e3', '1,', ',50', 'NaN']) {
    assert.equal(lerPreco(texto), null, texto);
  }
});

test('início: horário de São Paulo, e só datas que existem', () => {
  assert.equal(lerInicio('2027-02-10T20:30:00')?.toISOString(), '2027-02-10T23:30:00.000Z');
  assert.ok(lerInicio('2028-02-29T00:00'));
  for (const texto of [
    '',
    'amanhã',
    '2027-02-10',
    '2027-02-31T10:00',
    '2027-02-29T10:00',
    '2027-13-01T10:00',
    '2027-01-01T24:00',
    '2027-01-01T10:60',
    '275760-09-13T00:00',
  ]) {
    assert.equal(lerInicio(texto), null, texto);
  }
});

test('F02-CA-01: cada valor inválido tem mensagem própria', () => {
  assert.equal(errosCom({}), '');
  assert.match(errosCom({ nome: '  ' }), /Informe o nome\./);
  assert.match(errosCom({ nome: '\u200b' }), /Informe o nome\./);
  assert.match(errosCom({ nome: 'a\0b' }), /Informe o nome em uma linha/);
  assert.match(errosCom({ nome: 'a'.repeat(121) }), /até 120 caracteres/);
  assert.match(errosCom({ local: '' }), /Informe o local\./);
  assert.match(errosCom({ local: 'a\nb' }), /Informe o local em uma linha/);
  assert.match(errosCom({ inicio: '2027-01-10T12:00' }), /precisa estar no futuro/);
  assert.equal(errosCom({ inicio: '2027-01-10T12:01' }), '');
  assert.match(errosCom({ inicio: '2027-02-31T12:00' }), /data e hora de início válidas/);
  assert.equal(errosCom({ inicio: '2100-12-31T23:59' }), '');
  assert.match(errosCom({ inicio: '2101-01-01T00:00' }), /até o ano 2100/);
  for (const lotacao of ['', '0', '-1', '1,5', '1.5', 'dez', '1e3']) {
    assert.match(errosCom({ lotacao }), /número inteiro a partir de 1/, lotacao);
  }
  assert.equal(errosCom({ lotacao: '2147483647', preco: '21474836,47' }), '');
  assert.match(errosCom({ lotacao: '2147483648' }), /lotação máxima/);
  assert.match(errosCom({ lotacao: '9'.repeat(400) }), /lotação máxima/);
  assert.match(errosCom({ preco: '0' }), /maior que zero/);
  assert.match(errosCom({ preco: 'grátis' }), /Informe o preço/);
  assert.match(errosCom({ preco: '21474836,48' }), /O preço máximo é R\$ 21\.474\.836,47/);
  assert.match(errosCom({ preco: '9'.repeat(400) }), /preço máximo/);
});

test('data e preço são exibidos em pt-BR, com espaço comum no preço', () => {
  assert.equal(formatarData(new Date('2027-02-11T01:30:00Z')), '10/02/2027, 22:30');
  assert.equal(formatarPreco(10_000), 'R$ 100,00');
  assert.equal(formatarPreco(123_456_789), 'R$ 1.234.567,89');
});
