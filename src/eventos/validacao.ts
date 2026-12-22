import { campo } from '../http/campos.ts';
import { formatarPreco } from '../ui/formatos.ts';

export type DadosEvento = { nome: string; inicio: Date; local: string; lotacao: number; precoCentavos: number };
/** Os campos do formulário como foram digitados. */
export type ValoresEvento = Record<'nome' | 'inicio' | 'local' | 'lotacao' | 'preco', string>;

const MAIOR_INTEIRO = 2_147_483_647; // limite da coluna integer
const ANO_MAXIMO = 2100;
// São Paulo não tem horário de verão desde 2019, e todo início aceito está no futuro.
const FUSO = '-03:00';

export function lerValores(corpo: unknown): ValoresEvento {
  return {
    nome: campo(corpo, 'nome'),
    inicio: campo(corpo, 'inicio'),
    local: campo(corpo, 'local'),
    lotacao: campo(corpo, 'lotacao'),
    preco: campo(corpo, 'preco'),
  };
}

/** Valores de um evento gravado, prontos para o formulário. */
export function paraValores(dados: DadosEvento): ValoresEvento {
  const horaLocal = new Date(dados.inicio.getTime() - 3 * 60 * 60 * 1000);
  return {
    nome: dados.nome,
    inicio: horaLocal.toISOString().slice(0, 16),
    local: dados.local,
    lotacao: String(dados.lotacao),
    preco: (dados.precoCentavos / 100).toFixed(2).replace('.', ','),
  };
}

/** Lê o valor de `datetime-local` no horário de São Paulo. Data que não existe no calendário vira null. */
export function lerInicio(texto: string): Date | null {
  const minuto = texto.trim().match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::00(?:\.0+)?)?$/)?.[1];
  if (!minuto) return null;
  // Conforme o motor, 31/02 vira 03/03 ou data inválida: só vale se voltar igual.
  const calendario = new Date(`${minuto}Z`);
  if (Number.isNaN(calendario.getTime()) || calendario.toISOString().slice(0, 16) !== minuto) return null;
  return new Date(`${minuto}${FUSO}`);
}

/** Aceita `100`, `100,00`, `100.00` e `1.000,00`. Devolve centavos, ou null se o texto não for um valor. */
export function lerPreco(texto: string): number | null {
  const partes =
    texto.trim().match(/^(\d+|[1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d{1,2}))?$/) ?? texto.trim().match(/^(\d+)\.(\d{1,2})$/);
  if (!partes) return null;
  const [, reais = '', centavos = ''] = partes;
  return Number(reais.replaceAll('.', '')) * 100 + Number(centavos.padEnd(2, '0'));
}

function validarTexto(valor: string, artigo: string, maximo: number, erros: string[]): string {
  const texto = valor.trim();
  // Sem nenhum caractere visível conta como vazio.
  if (!/[^\p{C}\p{Z}]/u.test(texto)) erros.push(`Informe ${artigo}.`);
  else if (texto.length > maximo || /\p{Cc}/u.test(texto)) {
    erros.push(`Informe ${artigo} em uma linha, com até ${maximo} caracteres.`);
  }
  return texto;
}

export function validarEvento(
  valores: ValoresEvento,
  agora = new Date(),
): { dados: DadosEvento; erros?: undefined } | { erros: string[]; dados?: undefined } {
  const erros: string[] = [];
  const nome = validarTexto(valores.nome, 'o nome', 120, erros);

  const inicio = lerInicio(valores.inicio);
  if (!inicio) erros.push('Informe data e hora de início válidas.');
  else if (inicio <= agora) erros.push('O início precisa estar no futuro.');
  else if (Number(valores.inicio.trim().slice(0, 4)) > ANO_MAXIMO) {
    erros.push(`O início precisa ser até o ano ${ANO_MAXIMO}.`);
  }

  const local = validarTexto(valores.local, 'o local', 200, erros);

  const textoLotacao = valores.lotacao.trim();
  const lotacao = /^\d+$/.test(textoLotacao) ? Number(textoLotacao) : 0;
  if (lotacao < 1) erros.push('A lotação precisa ser um número inteiro a partir de 1, só com dígitos.');
  else if (lotacao > MAIOR_INTEIRO) erros.push(`A lotação máxima é ${MAIOR_INTEIRO}.`);

  const precoCentavos = lerPreco(valores.preco);
  if (precoCentavos === null) erros.push('Informe o preço em reais, como 100,00.');
  else if (precoCentavos < 1) erros.push('O preço precisa ser maior que zero.');
  else if (precoCentavos > MAIOR_INTEIRO) erros.push(`O preço máximo é ${formatarPreco(MAIOR_INTEIRO)}.`);

  if (erros.length > 0 || !inicio || precoCentavos === null) return { erros };
  return { dados: { nome, inicio, local, lotacao, precoCentavos } };
}
