import type { SecaoGestao } from '../eventos/gestao.ts';
import { formatarPreco } from '../ui/formatos.ts';
import { html } from '../ui/html.ts';
import { calcularPainel } from './servico.ts';

/** Em qualquer estado do evento. Os rótulos são os do brief. */
export const secaoPainel: SecaoGestao = async ({ db, evento }) => {
  const painel = await calcularPainel(db, evento.id);
  return html`<section>
<h2>Painel</h2>
<ul>
<li>Confirmados: ${painel.confirmados}</li>
<li>Pendentes: ${painel.pendentes}</li>
<li>Check-ins: ${painel.checkins}</li>
<li>Vagas disponíveis: ${painel.vagas}</li>
<li>Receita: ${formatarPreco(painel.receitaCentavos)}</li>
<li>Estornados: ${painel.estornados}</li>
</ul>
</section>`;
};
