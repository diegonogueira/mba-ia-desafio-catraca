# F04: Cancelamento (spec)

Regras: R11, R05. Consome F01: guarda; F02: evento, gestão; F03: ingressos, trava. Provê: evento cancelado e ingressos `refunded`/`cancelled`.

## Decisões

- **Uma transação:** trava o evento, confere que está `publicado`, muda para `cancelado` e, com um único `UPDATE`, leva `confirmed` a `refunded` e `pending` a `cancelled`. O prazo de 10 segundos é cumprido porque a mudança é imediata.
- **Resposta tardia do gateway:** a liquidação de F03 só altera ingresso `pending`. A cobrança vencida é marcada como processada, sem efeito no ingresso.
- **Marca de check-in** é preservada no ingresso estornado: é informação à parte do status.
- **Sem volta:** editar e publicar já exigem evento não cancelado (F02), sob a mesma trava.
- **Interface:** seção na página de gestão, só em evento publicado, com o botão dentro de um `<details>` como confirmação, sem JavaScript. Evento cancelado mostra o aviso `Evento cancelado` e nenhum formulário de edição.

## Rota

`POST /organizador/eventos/:id/cancelar`: publicado, volta à gestão; rascunho ou já cancelado, 409 com mensagem; de outro dono, 404.

## Interface para as outras features

```ts
// src/cancelamento/servico.ts
cancelarEvento(pool, eventoId, organizadorId): Promise<'cancelado' | 'nao_encontrado' | 'nao_publicado'>
```
