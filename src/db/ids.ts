import { randomInt } from 'node:crypto';

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** `prefixo_` + 10 caracteres aleatórios. */
export function gerarId(prefixo: string): string {
  return `${prefixo}_${Array.from({ length: 10 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('')}`;
}

/** Confira antes de consultar: o Postgres dá erro com byte nulo, que pode vir na URL como `%00`. */
export function idValido(prefixo: string, id: string): boolean {
  return id.startsWith(`${prefixo}_`) && /^[A-Za-z0-9]{10}$/.test(id.slice(prefixo.length + 1));
}
