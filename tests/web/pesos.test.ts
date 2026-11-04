import { expect, it } from 'vitest';
import { pesosToCents } from '../../apps/web/src/pesos';

it('lee miles con punto y decimales con coma', () => {
  expect(pesosToCents('15.000')).toBe(1_500_000);
  expect(pesosToCents('15.000,50')).toBe(1_500_050);
  expect(pesosToCents('15000')).toBe(1_500_000);
  expect(pesosToCents('15,50')).toBe(1_550);
});
