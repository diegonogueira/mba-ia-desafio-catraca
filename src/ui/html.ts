/** Trecho de HTML já seguro. Só a função `html` deve criá-lo. */
export class Html {
  readonly #texto: string;
  constructor(texto: string) {
    this.#texto = texto;
  }
  toString(): string {
    return this.#texto;
  }
}

const ENTIDADES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function interpolar(valor: unknown): string {
  if (valor instanceof Html) return valor.toString();
  if (Array.isArray(valor)) return valor.map(interpolar).join('');
  if (valor === null || valor === undefined || valor === false) return '';
  return String(valor).replace(/[&<>"']/g, (c) => ENTIDADES[c] ?? c);
}

/** Escapa toda interpolação, menos `Html` aninhado. Listas são concatenadas; null, undefined e false somem. */
export function html(partes: TemplateStringsArray, ...valores: unknown[]): Html {
  return new Html(partes.reduce((texto, parte, i) => texto + interpolar(valores[i - 1]) + parte));
}
