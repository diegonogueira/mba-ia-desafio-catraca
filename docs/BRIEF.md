# Brief da fundadora

Fonte das regras R01 a R13, do gateway simulado e da API de parceiros. PRD e contratos rastreiam estes identificadores. Em caso de divergência, este arquivo vence.

## Quem usa

- **Visitante:** sem login, vê a vitrine de eventos.
- **Participante:** cria a própria conta (nome, e-mail e senha), entra, sai, compra ingressos e vê os próprios ingressos.
- **Organizador:** não se cadastra pelo produto; as contas vêm da seed. Cria e opera os próprios eventos.
- **Parceiro:** sistema externo que vende ingressos pela API de parceiros, autenticado por uma chave.

## Status do ingresso

| Rótulo (interface) | Valor (API) | Quando |
|---|---|---|
| pendente | `pending` | compra criada, aguardando o gateway |
| confirmado | `confirmed` | o gateway aprovou |
| recusado | `declined` | o gateway recusou |
| cancelado | `cancelled` | estava pendente quando o evento foi cancelado |
| estornado | `refunded` | estava confirmado quando o evento foi cancelado |

Ter passado pelo check-in não é status: é o campo `checkedIn`.

## Regras

- **R01.** Evento tem nome, data e hora de início, local, lotação (inteiro, mínimo 1) e preço (reais, maior que zero). O início precisa estar no futuro, ao criar e ao editar.
- **R02.** Todo evento nasce rascunho. Só evento publicado e não cancelado aparece na vitrine e na listagem da API e aceita compras.
- **R03.** A lotação nunca fica menor que as vagas ocupadas (R05). Mudança de preço vale só para compras feitas depois dela.
- **R04.** Cada evento tem uma página de gestão com URL própria, onde o organizador edita, publica, cancela, faz o check-in e vê o painel.
- **R05.** Vagas ocupadas = pendentes + confirmados. Vagas disponíveis = lotação - ocupadas; em evento cancelado, zero.
- **R06.** Cada compra é de um ingresso, pela vitrine ou pela API. Nasce pendente, já ocupa vaga e é respondida sem esperar o gateway.
- **R07.** Sem vaga, a compra é recusada: a vitrine exibe `Ingressos esgotados` e a API responde `sold_out`. As vagas ocupadas nunca passam da lotação, nem com compras simultâneas.
- **R08.** Gateway aprova: confirmado. Gateway recusa: recusado, e a vaga é liberada.
- **R09.** Cada ingresso tem código único, usado no check-in. "Meus ingressos" mostra evento, status e código de cada ingresso do participante.
- **R10.** No check-in, a primeira situação verdadeira define a mensagem:
  1. código não existe ou é de outro evento: `Ingresso inválido para este evento`
  2. evento cancelado: `Evento cancelado`
  3. ingresso não confirmado: `Ingresso não confirmado`
  4. já passou pelo check-in: `Ingresso já utilizado`
  5. nenhuma das anteriores: `Entrada liberada`

  Em evento cancelado, `Evento cancelado` pode aparecer no lugar do campo; se o campo continuar disponível, vale a lista.
- **R11.** O organizador pode cancelar um evento publicado, sem volta: sai da vitrine e da API, não vende, não é editado nem republicado. Em até 10 segundos, confirmados viram estornados e pendentes viram cancelados. Resposta do gateway que chegue depois não muda nenhum deles.
- **R12.** O painel na página de gestão conta as vendas da vitrine e da API:
  - Confirmados: ingressos confirmados, inclusive os que já passaram pelo check-in
  - Pendentes: ingressos pendentes
  - Check-ins: confirmados que já passaram pelo check-in
  - Vagas disponíveis: conforme R05
  - Receita: soma do valor pago pelos confirmados, com o preço vigente em cada compra
  - Estornados: ingressos estornados
- **R13.** Cada organizador só vê e opera os próprios eventos, inclusive por endereço direto. Participante e visitante não acessam a área de organizador.

## Gateway simulado (modo padrão)

| Final do cartão | Resultado | Resposta |
|---|---|---|
| 0001 | aprovado | 2 a 5 s |
| 0002 | recusado | 2 a 5 s |
| 0003 | aprovado | 30 a 40 s |
| 0004 | recusado | 30 a 40 s |
| outro | recusado | 2 a 5 s |

O cartão tem 16 dígitos; fora disso, a compra é rejeitada antes de criar o ingresso.

## API de parceiros (contrato fixo)

Toda rota exige `X-Api-Key`. Sem ela ou com chave inválida: `401 {"error":"unauthorized"}`. IDs são strings.

- `GET /api/partner/events` → `200` com lista de `{ id, name, startsAt, priceCents, availableSeats }`, só publicados e não cancelados.
- `POST /api/partner/events/{eventId}/purchases` com `{ buyerEmail, cardNumber }` → `202 { ticketId, code, status: "pending" }`. Erros, nesta ordem:
  1. corpo inválido (campo faltando, e-mail mal formado, cartão sem 16 dígitos): `422 {"error":"invalid_request"}`
  2. evento inexistente, rascunho ou cancelado: `404 {"error":"event_not_available"}`
  3. sem vaga: `409 {"error":"sold_out"}`
- `GET /api/partner/tickets/{ticketId}` → `200 { ticketId, code, eventId, status, checkedIn }`, de qualquer canal. Inexistente: `404 {"error":"ticket_not_found"}`.

Compras pela API não ficam vinculadas a contas de participante, mas valem para lotação, painel, check-in e cancelamento como as da vitrine.
