/** Lê um campo de formulário. Ausente, repetido ou de outro tipo vira texto vazio. */
export function campo(corpo: unknown, nome: string): string {
  if (typeof corpo !== 'object' || corpo === null) return '';
  const valor = (corpo as Record<string, unknown>)[nome];
  return typeof valor === 'string' ? valor : '';
}
