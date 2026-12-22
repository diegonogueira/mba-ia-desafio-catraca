# F07: Painel (contrato)

## Pré-requisitos de ambiente

- Docker, Git, `curl` e Node.js LTS. Clone próprio do commit avaliado.
- Subir com `COMPOSE_PROJECT_NAME` e `CATRACA_PORT` próprios (ver `AGENTS.md`); `$WEB` = `$API` = `http://localhost:$CATRACA_PORT`.
- Contas da seed: `organizador.a@catraca.test` / `organizador-a-123`, `organizador.b@catraca.test` / `organizador-b-123`, `participante@catraca.test` / `participante-123`. Chave: `$KEY` = `catraca-parceiro-local`.
- Modo padrão, sem alterar atrasos do gateway. Telas podem ser exercitadas por navegador ou por HTTP com cookie de sessão.

## Itens

| Item | Como verificar | Resultado esperado |
|---|---|---|
| F07-CT-01 | Gestão de evento recém-publicado de lotação 2 | Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 2, Receita R$ 0,00, Estornados 0 |
| F07-CT-02 | Uma compra na vitrine (0001) e uma na API (0004), esperar a primeira confirmar | Confirmados 1, Pendentes 1, Vagas 0, Receita só da confirmada |
| F07-CT-03 | 45 s depois da compra 0004 | Pendentes 0, Vagas 1, Receita igual |
| F07-CT-04 | Comprar pela API a R$ 100,00, mudar para R$ 150,00 e lotação 3, comprar mais um | Confirmados 3, Vagas 0, Receita R$ 350,00 |
| F07-CT-05 | Mudar só a lotação de 3 para 5 | Vagas disponíveis 2; demais iguais |
| F07-CT-06 | Um check-in liberado, uma repetição e um código inválido | Check-ins 1; Confirmados igual |
| F07-CT-07 | Evento com um confirmado que passou pelo check-in, um confirmado e um pendente; cancelar | Confirmados 0, Pendentes 0, Check-ins 0, Vagas 0, Receita R$ 0,00, Estornados 2 |
| F07-CT-08 | Abrir a gestão como organizador B, participante e visitante | nenhum número do painel |

## Mapeamento

| Critério | Itens |
|---|---|
| F07-CA-01 | F07-CT-01 |
| F07-CA-02 | F07-CT-08 |
| X-F02-F07-01 | F07-CT-01, F07-CT-05 |
| X-F03-F07-01 | F07-CT-02, F07-CT-03, F07-CT-04 |
| X-F04-F07-01 | F07-CT-07 |
| X-F05-F07-01 | F07-CT-02, F07-CT-04 |
| X-F06-F07-01 | F07-CT-06 |
