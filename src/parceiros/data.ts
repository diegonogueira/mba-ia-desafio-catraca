const PARTES = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZoneName: 'longOffset',
});

/** `2027-12-31T20:00:00-03:00`: hora de São Paulo, com o deslocamento que valia naquela data. */
export function isoSaoPaulo(data: Date): string {
  const p = Object.fromEntries(PARTES.formatToParts(data).map(({ type, value }) => [type, value]));
  const deslocamento = p.timeZoneName?.replace('GMT', '');
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${deslocamento}`;
}
