import type pg from 'pg';
import { emTransacao } from '../db/tx.ts';
import { travarEvento } from '../eventos/repo.ts';
import { cartaoValido, simularCobranca } from '../pagamento/gateway.ts';
import { type Canal, criarCobranca, criarIngresso, type Ingresso } from './repo.ts';
import { vagasDisponiveis, vagasOcupadas } from './vagas.ts';

export type Compra = {
  eventoId: string;
  /** Null no canal `api`. */
  participanteId: string | null;
  email: string;
  /** Já conferido com `cartaoValido`. */
  cartao: string;
  canal: Canal;
};
export type ResultadoCompra = { tipo: 'criado'; ingresso: Ingresso } | { tipo: 'indisponivel' } | { tipo: 'esgotado' };

/** Única porta de venda, para a vitrine e para a API. Não espera o gateway: o ingresso nasce pendente. */
export async function comprarIngresso(pool: pg.Pool, compra: Compra): Promise<ResultadoCompra> {
  if (!cartaoValido(compra.cartao)) throw new Error('cartão não conferido antes da compra');
  const resposta = simularCobranca(compra.cartao);

  return emTransacao(pool, async (tx) => {
    // Estado, vagas e preço só são lidos com a trava: nada muda entre conferir e gravar.
    const evento = await travarEvento(tx, compra.eventoId);
    if (evento?.status !== 'publicado') return { tipo: 'indisponivel' };
    if (vagasDisponiveis(evento, await vagasOcupadas(tx, evento.id)) < 1) return { tipo: 'esgotado' };

    const ingresso = await criarIngresso(tx, {
      eventoId: evento.id,
      participanteId: compra.participanteId,
      compradorEmail: compra.email,
      canal: compra.canal,
      precoPagoCentavos: evento.precoCentavos,
    });
    await criarCobranca(tx, ingresso.id, compra.cartao, resposta);
    return { tipo: 'criado', ingresso };
  });
}
