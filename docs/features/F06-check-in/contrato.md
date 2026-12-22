# F06: Check-in (contrato)

## Pré-requisitos de ambiente

- Docker, Git, `curl` e Node.js LTS. Clone próprio do commit avaliado.
- Subir com `COMPOSE_PROJECT_NAME` e `CATRACA_PORT` próprios (ver `AGENTS.md`); `$WEB` = `$API` = `http://localhost:$CATRACA_PORT`.
- Contas da seed: `organizador.a@catraca.test` / `organizador-a-123`, `organizador.b@catraca.test` / `organizador-b-123`, `participante@catraca.test` / `participante-123`. Chave: `$KEY` = `catraca-parceiro-local`.
- Modo padrão, sem alterar atrasos do gateway. Telas podem ser exercitadas por navegador ou por HTTP com cookie de sessão.
- Avaliado na `main` com a wave 4 integrada: os itens de encontro usam o cancelamento (F04) e a API (F05).

## Itens

| Item | Como verificar | Resultado esperado |
|---|---|---|
| F06-CT-01 | Na gestão de E1, informar `ZZZZZZZZ` | `Ingresso inválido para este evento` |
| F06-CT-02 | Informar em E1 código confirmado de outro evento | `Ingresso inválido para este evento` |
| F06-CT-03 | Código pendente (0003, antes de 30 s) e código recusado (0002, após 5 s) | `Ingresso não confirmado` nos dois |
| F06-CT-04 | Código copiado de "Meus ingressos", já confirmado; repetir | `Entrada liberada`; depois `Ingresso já utilizado` |
| F06-CT-05 | 10 POST simultâneos com o mesmo código confirmado | exatamente um `Entrada liberada` |
| F06-CT-06 | Organizador B, participante e visitante: POST em `/checkin` de evento de A com código válido | 404, 403 e 302; depois, A ainda consegue liberar o código |
| F06-CT-07 | Evento cancelado: código estornado e código de outro evento | `Evento cancelado` e `Ingresso inválido para este evento` |
| F06-CT-08 | Código de compra pela API, confirmada; consultar o ingresso antes e depois | `checkedIn` passa de false a true; `status` segue `confirmed` |

## Mapeamento

| Critério | Itens |
|---|---|
| F06-CA-01 | F06-CT-01, F06-CT-02 |
| F06-CA-02 | F06-CT-03 |
| F06-CA-03 | F06-CT-04, F06-CT-05 |
| X-F01-F06-01 | F06-CT-06 |
| X-F02-F06-01 | F06-CT-02, F06-CT-04 |
| X-F03-F06-01 | F06-CT-03, F06-CT-04 |
| X-F04-F06-01 | F06-CT-07 |
| X-F05-F06-01 | F06-CT-08 |
