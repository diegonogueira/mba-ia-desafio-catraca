# F03: Compra e pagamento (spec)

Regras: R03, R05 a R09. Consome F01: sessão do participante; F02: evento, vitrine, edição. Provê: compra, ingresso, vagas, liquidação, "Meus ingressos".

## R07 sob concorrência

`comprarIngresso` roda em uma transação `READ COMMITTED`:

1. `SELECT ... FROM eventos WHERE id = $1 FOR UPDATE`: compras do mesmo evento entram em fila.
2. Confere se o evento está publicado.
3. Conta `pending` + `confirmed`. Como a trava já foi obtida, a contagem enxerga toda compra anterior confirmada no banco.
4. Sem vaga, devolve `esgotado`. Com vaga, insere ingresso e cobrança.

Edição de lotação e cancelamento usam a mesma trava, então não há janela entre conferir e gravar. Compras de eventos diferentes não se bloqueiam. A ordem é sempre evento, depois ingresso, o que evita deadlock.

**Como se prova:** teste com 30 compras para 5 vagas em 20 eventos novos por execução e corrida de compra com redução de lotação. O resultado do mesmo teste sem a trava fica registrado em `prova-concorrencia.md`, nesta pasta.

## Gateway assíncrono

- A compra grava uma linha em `cobrancas` na mesma transação, com `responder_em` e `resultado` sorteados pelo gateway simulado, e responde na hora.
- Um worker no processo do app busca cobranças vencidas a cada 200 ms e liquida cada uma: trava o evento, muda o ingresso **só se ainda estiver `pending`** e marca a cobrança como processada.
- Como a cobrança está no banco, reiniciar o app não a perde.
- Atrasos: 2 a 4 s (rápido) e 30 a 38 s (lento). A folga garante que worker e recarga caibam nas faixas do brief. `GATEWAY_ESCALA_ATRASO` (padrão 1) existe só para os testes.
- Do cartão, só os 4 últimos dígitos são gravados.

## Modelo

- `ingressos(id tkt_*, codigo único, evento_id, participante_id null na API, comprador_email, canal vitrine|api, status, preco_pago_centavos, checked_in_at, criado_em)`. O schema já traz os cinco status e `checked_in_at`; F04 e F06 só escrevem neles.
- `cobrancas(ingresso_id, cartao_final, resultado, responder_em, processada_em)`.
- Código: 8 caracteres de um alfabeto sem 0, O, 1, I e L, com restrição única no banco e nova tentativa em colisão.

## Rotas

| Rota | Efeito |
|---|---|
| `GET /eventos/:id` | ganha formulário de cartão, ou `Ingressos esgotados` no lugar |
| `POST /eventos/:id/comprar` | exige participante; sucesso vai para `/meus-ingressos`; sem vaga, 409 com `Ingressos esgotados`; cartão inválido, 422 |
| `GET /meus-ingressos` | ingressos do participante logado |
| `POST /organizador/eventos/:id/editar` | passa a rejeitar lotação abaixo das vagas ocupadas |

## Interface para as outras features

```ts
// src/ingressos/servico.ts
comprarIngresso(pool, { eventoId, participanteId, email, cartao, canal })
  : Promise<{ tipo: 'criado'; ingresso } | { tipo: 'indisponivel' } | { tipo: 'esgotado' }>
buscarIngresso(db, id): Promise<Ingresso | null>
cartaoValido(v: unknown): v is string        // exatamente 16 dígitos
// src/ingressos/vagas.ts
vagasOcupadas(db, eventoId): Promise<number>
vagasDisponiveis(evento, ocupadas): number   // zero em evento cancelado
listarAVenda(db): Promise<(Evento & { vagas: number })[]>
```
