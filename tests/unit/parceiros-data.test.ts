import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isoSaoPaulo } from '../../src/parceiros/data.ts';

test('startsAt usa a hora e o deslocamento de São Paulo na data', () => {
  assert.equal(isoSaoPaulo(new Date('2027-12-31T23:00:00Z')), '2027-12-31T20:00:00-03:00');
  assert.equal(isoSaoPaulo(new Date('2028-01-01T03:00:00Z')), '2028-01-01T00:00:00-03:00');
  assert.equal(isoSaoPaulo(new Date('2018-12-01T12:00:00Z')), '2018-12-01T10:00:00-02:00', 'horário de verão');
});
