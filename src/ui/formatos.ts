const DATA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const REAIS = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** `31/12/2027, 20:00`, no horário de São Paulo. */
export function formatarData(data: Date): string {
  return DATA.format(data);
}

/** `R$ 1.000,00`, com espaço comum: o do `Intl` é inseparável e atrapalha a busca por texto. */
export function formatarPreco(centavos: number): string {
  return `R$ ${REAIS.format(centavos / 100)}`;
}
