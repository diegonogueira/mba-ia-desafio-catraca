import type { SecaoGestao } from '../eventos/gestao.ts';
import { html } from '../ui/html.ts';

/** Disponível em qualquer estado do evento: em evento cancelado, vale a lista inteira de R10. */
export const secaoCheckin: SecaoGestao = ({ evento, checkin }) => html`<section>
<h2>Check-in</h2>
${checkin && html`<p role="status"><strong>${checkin}</strong></p>`}
<form method="post" action="/organizador/eventos/${evento.id}/checkin">
<label for="codigo">Código do ingresso</label>
<input id="codigo" name="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false">
<button>Fazer check-in</button>
</form>
</section>`;
