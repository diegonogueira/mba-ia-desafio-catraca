import { type Html, html } from '../ui/html.ts';
import type { ValoresEvento } from './validacao.ts';

const VAZIO: ValoresEvento = { nome: '', inicio: '', local: '', lotacao: '', preco: '' };

/** Sem `required`, `min` ou `step`: quem valida e explica o erro é o servidor. */
export function formularioEvento(acao: string, botao: string, valores = VAZIO): Html {
  return html`<form method="post" action="${acao}" novalidate>
<label for="nome">Nome</label>
<input id="nome" name="nome" value="${valores.nome}">
<label for="inicio">Início (horário de São Paulo)</label>
<input id="inicio" name="inicio" type="datetime-local" value="${valores.inicio}">
<label for="local">Local</label>
<input id="local" name="local" value="${valores.local}">
<label for="lotacao">Lotação</label>
<input id="lotacao" name="lotacao" inputmode="numeric" value="${valores.lotacao}">
<label for="preco">Preço (R$)</label>
<input id="preco" name="preco" inputmode="decimal" value="${valores.preco}">
<button>${botao}</button>
</form>`;
}
