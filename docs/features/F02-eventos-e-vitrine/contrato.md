# F02: Eventos e vitrine (contrato)

## Pré-requisitos de ambiente

- Docker, Git, `curl` e Node.js LTS. Clone próprio do commit avaliado.
- Subir com `COMPOSE_PROJECT_NAME` e `CATRACA_PORT` próprios (ver `AGENTS.md`); `$WEB` = `$API` = `http://localhost:$CATRACA_PORT`.
- Contas da seed: `organizador.a@catraca.test` / `organizador-a-123`, `organizador.b@catraca.test` / `organizador-b-123`, `participante@catraca.test` / `participante-123`. Chave: `$KEY` = `catraca-parceiro-local`.
- Modo padrão, sem alterar atrasos do gateway. Telas podem ser exercitadas por navegador ou por HTTP com cookie de sessão.

## Itens

| Item | Como verificar | Resultado esperado |
|---|---|---|
| F02-CT-01 | Como A, criar evento válido (lotação 2, R$ 100,00, mês seguinte) | criado como rascunho; abre em URL de gestão própria |
| F02-CT-02 | Criar com data de ontem; lotação 0; lotação 1,5; preço 0; nome vazio; local vazio | cada um rejeitado com mensagem; nada novo na lista |
| F02-CT-03 | Editar evento existente com data de ontem | rejeitado; dados anteriores mantidos |
| F02-CT-04 | Deslogado, abrir a vitrine e `/eventos/:id` do rascunho | evento não aparece; página responde 404 |
| F02-CT-05 | Publicar e abrir a vitrine deslogado | evento aparece com nome, data, local e preço |
| F02-CT-06 | Na gestão, editar nome, local, data, preço e lotação válidos | aceito, e a vitrine mostra os valores novos |
| F02-CT-07 | Como B: abrir `/organizador` e a URL de gestão do evento de A | lista sem o evento; URL responde 404 sem nome, números ou local |
| F02-CT-08 | Como B: POST em `/editar` e `/publicar` do evento de A | 404, e o evento de A não muda |
| F02-CT-09 | Como participante e deslogado, abrir a URL de gestão do evento de A | 403 e 302 para `/entrar`, sem dados do evento |

## Mapeamento

| Critério | Itens |
|---|---|
| F02-CA-01 | F02-CT-01, F02-CT-02, F02-CT-03 |
| F02-CA-02 | F02-CT-04, F02-CT-05 |
| F02-CA-03 | F02-CT-01, F02-CT-06 |
| F02-CA-04 | F02-CT-07, F02-CT-08, F02-CT-09 |
| X-F01-F02-01 | F02-CT-01, F02-CT-07, F02-CT-08 |
