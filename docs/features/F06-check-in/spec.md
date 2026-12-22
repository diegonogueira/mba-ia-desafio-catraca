# F06: Check-in (spec)

Regras: R10, R09. Consome F01: guarda; F02: evento, gestão; F03: ingresso, código, status. Provê: `checked_in_at` e mensagens.

## Decisões

- **Uma transação:** trava o evento, busca o ingresso por código **e** evento e avalia R10 na ordem do brief. Se liberar, grava `checked_in_at`. Duas tentativas simultâneas entram em fila, então só uma libera.
- **Ordem:** a busca do código vem antes da conferência de evento cancelado, como em R10.
- **Entrada:** o código é aparado e convertido para maiúsculas. Vazio conta como inexistente.
- **Interface:** seção na página de gestão. O POST responde a própria página com a mensagem exata, já com os números atualizados. O campo continua disponível em evento cancelado, então vale a lista inteira.

## Rota

`POST /organizador/eventos/:id/checkin`, campo `codigo`. As cinco situações respondem 200 com a mensagem; evento de outro dono, 404.

## Interface para as outras features

```ts
// src/checkin/servico.ts
fazerCheckin(pool, eventoId, organizadorId, codigo): Promise<MensagemCheckin | null>
```
