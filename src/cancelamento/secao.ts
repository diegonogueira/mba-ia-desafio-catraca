import type { SecaoGestao } from '../eventos/gestao.ts';
import { html } from '../ui/html.ts';
import { podeCancelar } from './servico.ts';

/** O `<details>` é a confirmação: o botão só aparece depois de aberto. */
export const secaoCancelamento: SecaoGestao = ({ evento }) => {
  if (evento.status === 'cancelado') return html`<p class="aviso">Evento cancelado</p>`;
  return (
    podeCancelar(evento) &&
    html`<section>
<h2>Cancelamento</h2>
<details>
<summary>Cancelar este evento</summary>
<p>O evento sai da vitrine, os ingressos confirmados são estornados e os pendentes, cancelados. Não há como desfazer.</p>
<form method="post" action="/organizador/eventos/${evento.id}/cancelar"><button>Confirmar cancelamento</button></form>
</details>
</section>`
  );
};
