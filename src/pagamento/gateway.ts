import { randomInt } from 'node:crypto';

export type ResultadoCobranca = 'aprovado' | 'recusado';
export type RespostaGateway = { resultado: ResultadoCobranca; atrasoMs: number };

// Abaixo do teto do brief (5 s e 40 s), para caber a espera do worker e a recarga da página.
const RAPIDO = [2_100, 4_000] as const;
const LENTO = [30_100, 38_000] as const;

const POR_FINAL: Record<string, [ResultadoCobranca, readonly [number, number]]> = {
  '0001': ['aprovado', RAPIDO],
  '0002': ['recusado', RAPIDO],
  '0003': ['aprovado', LENTO],
  '0004': ['recusado', LENTO],
};

/** Exatamente 16 dígitos ASCII. */
export function cartaoValido(valor: unknown): valor is string {
  return typeof valor === 'string' && /^[0-9]{16}$/.test(valor);
}

/** Lê GATEWAY_ESCALA_ATRASO, que só os testes definem. Sem ela, vale o tempo do brief. */
export function lerEscala(texto = process.env.GATEWAY_ESCALA_ATRASO): number {
  if (texto === undefined) return 1;
  if (!/^\d+(\.\d+)?$/.test(texto)) throw new Error('GATEWAY_ESCALA_ATRASO precisa ser um número a partir de 0');
  return Number(texto);
}

/** Decide, pelo final do cartão, o que o gateway vai responder e daqui a quanto tempo. */
export function simularCobranca(cartao: string, escala = lerEscala()): RespostaGateway {
  const [resultado, [minimo, maximo]] = POR_FINAL[cartao.slice(-4)] ?? ['recusado', RAPIDO];
  return { resultado, atrasoMs: randomInt(minimo, maximo + 1) * escala };
}
