# F05: API de parceiros (contrato)

## Pré-requisitos de ambiente

- Docker, Git, `curl` e Node.js LTS. Clone próprio do commit avaliado.
- Subir com `COMPOSE_PROJECT_NAME` e `CATRACA_PORT` próprios (ver `AGENTS.md`); `$WEB` = `$API` = `http://localhost:$CATRACA_PORT`.
- Contas da seed: `organizador.a@catraca.test` / `organizador-a-123`, `organizador.b@catraca.test` / `organizador-b-123`, `participante@catraca.test` / `participante-123`. Chave: `$KEY` = `catraca-parceiro-local`.
- Modo padrão, sem alterar atrasos do gateway. Telas podem ser exercitadas por navegador ou por HTTP com cookie de sessão.
- Avaliado na `main` com a wave 4 integrada: os itens de encontro usam o cancelamento (F04) e o check-in (F06).

## Itens

| Item | Como verificar | Resultado esperado |
|---|---|---|
| F05-CT-01 | `GET /api/partner/events` com evento publicado de lotação 2 e R$ 100,00 | 200; objeto com exatamente `id`, `name`, `startsAt` (ISO com deslocamento), `priceCents` 10000 e `availableSeats` 2 |
| F05-CT-02 | Rascunho antes e depois de publicar | fora da lista; depois, na lista com a data cadastrada |
| F05-CT-03 | Comprar com 0001 | 202 com exatamente `ticketId`, `code` e `status` `pending`; confirmado em até 5 s |
| F05-CT-04 | `GET /api/partner/tickets/{id}` | 200 com exatamente `ticketId`, `code`, `eventId`, `status` e `checkedIn` booleano |
| F05-CT-05 | As três rotas sem chave e com chave errada, inclusive POST com corpo inválido | 401 `{"error":"unauthorized"}` |
| F05-CT-06 | POST em evento inexistente com corpo inválido (campo faltando, e-mail `x`, cartão `123`, JSON quebrado) | 422 `{"error":"invalid_request"}` em todos |
| F05-CT-07 | POST válido em evento inexistente e em rascunho | 404 `{"error":"event_not_available"}` |
| F05-CT-08 | Lotar o evento com compra 0004; comprar de novo; abrir a vitrine | `availableSeats` 0; 409 `{"error":"sold_out"}`; vitrine com `Ingressos esgotados` |
| F05-CT-09 | 45 s depois da compra 0004 | `declined`, e `availableSeats` volta a subir |
| F05-CT-10 | Consultar ticket inexistente | 404 `{"error":"ticket_not_found"}` |
| F05-CT-11 | Rajada do passo 15 do enunciado (30 `curl` com `xargs -P 30`), em 4 eventos novos de lotação 5 | 5 respostas 202 e 25 respostas 409 em cada |
| F05-CT-12 | Comprar na vitrine e consultar o ingresso pela API (id obtido no banco) | mesmo código e status de "Meus ingressos" |
| F05-CT-13 | Cancelar evento com vendas da API | sai da lista; compra 404; ingressos `refunded` ou `cancelled` |
| F05-CT-14 | Check-in com o `code` de uma compra da API confirmada | `Entrada liberada`; consulta mostra `checkedIn` true e `status` `confirmed` |

## Mapeamento

| Critério | Itens |
|---|---|
| F05-CA-01 | F05-CT-01, F05-CT-03, F05-CT-04 |
| F05-CA-02 | F05-CT-05 |
| F05-CA-03 | F05-CT-06, F05-CT-07, F05-CT-08, F05-CT-10 |
| X-F02-F05-01 | F05-CT-02 |
| X-F03-F05-01 | F05-CT-08, F05-CT-09 |
| X-F03-F05-02 | F05-CT-11 |
| X-F03-F05-03 | F05-CT-12 |
| X-F04-F05-01 | F05-CT-13 |
| X-F05-F06-01 | F05-CT-14 |
