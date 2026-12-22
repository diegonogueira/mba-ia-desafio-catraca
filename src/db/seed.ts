import type pg from 'pg';
import { criarUsuario, type Papel } from '../auth/usuarios.ts';

// Credenciais locais, publicadas no contrato de F01.
const CONTAS: { nome: string; email: string; senha: string; papel: Papel }[] = [
  { nome: 'Ana Organizadora', email: 'organizador.a@catraca.test', senha: 'organizador-a-123', papel: 'organizador' },
  { nome: 'Bruno Organizador', email: 'organizador.b@catraca.test', senha: 'organizador-b-123', papel: 'organizador' },
  { nome: 'Paula Participante', email: 'participante@catraca.test', senha: 'participante-123', papel: 'participante' },
];

/** Pode rodar a cada subida: conta que já existe não é alterada nem duplicada. */
export async function semear(pool: pg.Pool): Promise<void> {
  await Promise.all(CONTAS.map((conta) => criarUsuario(pool, conta)));
}
