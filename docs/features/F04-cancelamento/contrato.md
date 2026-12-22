# F04: Cancelamento (contrato)

## Pré-requisitos de ambiente

- Docker, Git, `curl` e Node.js LTS. Clone próprio do commit avaliado.
- Subir com `COMPOSE_PROJECT_NAME` e `CATRACA_PORT` próprios (ver `AGENTS.md`); `$WEB` = `$API` = `http://localhost:$CATRACA_PORT`.
- Contas da seed: `organizador.a@catraca.test` / `organizador-a-123`, `organizador.b@catraca.test` / `organizador-b-123`, `participante@catraca.test` / `participante-123`. Chave: `$KEY` = `catraca-parceiro-local`.
- Modo padrão, sem alterar atrasos do gateway. Telas podem ser exercitadas por navegador ou por HTTP com cookie de sessão.
- Avaliado na `main` com a wave 4 integrada: os itens de encontro usam a API (F05) e o check-in (F06).

## Itens

| Item | Como verificar | Resultado esperado |
|---|---|---|
| F04-CT-01 | Tentar cancelar um rascunho por POST direto | recusado; continua rascunho e pode ser publicado |
| F04-CT-02 | Evento com um ingresso confirmado (0001), um recusado (0002) e um pendente (0003); cancelar antes de 30 s | em até 10 s: estornado, recusado, cancelado |
| F04-CT-03 | 45 s depois da compra com 0003 | os três status iguais aos do item anterior |
| F04-CT-04 | "Meus ingressos" do comprador da vitrine | mostra `estornado` ou `cancelado` conforme o caso |
| F04-CT-05 | Abrir a gestão do evento cancelado | sem formulário de edição nem botão de publicar; aviso `Evento cancelado` |
| F04-CT-06 | Como dono, POST direto em `/editar`, `/publicar` e `/cancelar` do cancelado | recusados; nada muda |
| F04-CT-07 | Vitrine e `/eventos/:id` deslogado | evento fora da vitrine; página 404 |
| F04-CT-08 | Organizador B, participante e visitante: POST em `/cancelar` de evento publicado de A | 404, 403 e 302; evento continua publicado |
| F04-CT-09 | `GET /api/partner/events` e compra pela API no cancelado | fora da lista; 404 `event_not_available` |
| F04-CT-10 | Check-in, no cancelado, do código estornado e de código de outro evento | `Evento cancelado` e `Ingresso inválido para este evento` |

## Mapeamento

| Critério | Itens |
|---|---|
| F04-CA-01 | F04-CT-01, F04-CT-02, F04-CT-06 |
| F04-CA-02 | F04-CT-02 |
| F04-CA-03 | F04-CT-03 |
| F04-CA-04 | F04-CT-05, F04-CT-06 |
| X-F01-F04-01 | F04-CT-08 |
| X-F02-F04-01 | F04-CT-05, F04-CT-07 |
| X-F03-F04-01 | F04-CT-02, F04-CT-03, F04-CT-04 |
| X-F04-F05-01 | F04-CT-02, F04-CT-09 |
| X-F04-F06-01 | F04-CT-10 |
