import { randomInt } from 'node:crypto';

// Sem 0, O, 1, I e L, que se confundem na leitura.
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function gerarCodigo(): string {
  return Array.from({ length: 8 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');
}

export function codigoValido(texto: string): boolean {
  return /^[A-HJKMNP-Z2-9]{8}$/.test(texto);
}
