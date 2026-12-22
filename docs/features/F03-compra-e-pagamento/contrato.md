# F03: Compra e pagamento (contrato)

## Pré-requisitos de ambiente

- Docker, Git, `curl` e Node.js LTS. Clone próprio do commit avaliado.
- Subir com `COMPOSE_PROJECT_NAME` e `CATRACA_PORT` próprios (ver `AGENTS.md`); `$WEB` = `$API` = `http://localhost:$CATRACA_PORT`.
- Contas da seed: `organizador.a@catraca.test` / `organizador-a-123`, `organizador.b@catraca.test` / `organizador-b-123`, `participante@catraca.test` / `participante-123`. Chave: `$KEY` = `catraca-parceiro-local`.
- Modo padrão, sem alterar atrasos do gateway. Telas podem ser exercitadas por navegador ou por HTTP com cookie de sessão.
- Antes da F05 não há API: os itens usam a vitrine.

## Itens

| Item | Como verificar | Resultado esperado |
|---|---|---|
| F03-CT-01 | Conta nova compra evento publicado com `4000000000000001`; abrir "Meus ingressos" | resposta imediata; ingresso pendente com evento e código |
| F03-CT-02 | Recarregar até 5 s depois da compra | confirmado |
| F03-CT-03 | Evento de lotação 1: comprar com final 0004, e antes de 30 s outro participante abre a página e tenta comprar | `Ingressos esgotados` na página e na resposta à tentativa direta |
| F03-CT-04 | 45 s depois da compra do item anterior | ingresso recusado e a compra volta a ser aceita |
| F03-CT-05 | 30 POST simultâneos em evento novo de lotação 5, com sessão de participante; repetir em outro evento | exatamente 5 aceitos por evento |
| F03-CT-06 | `./scripts/gates.sh` e ler `prova-concorrencia.md` | teste de rajada passa; o documento mostra o teste falhando sem a trava |
| F03-CT-07 | "Meus ingressos" do participante da seed | não mostra ingressos da conta nova |
| F03-CT-08 | Comprar com `123`, com 17 dígitos e com letras | rejeitados com mensagem; nenhum ingresso novo |
| F03-CT-09 | Comprar com finais 0002, 0003 e 9999 e medir o tempo até mudar | recusado em 2 a 5 s; confirmado em 30 a 40 s; recusado em 2 a 5 s |
| F03-CT-10 | Comprar com 0003, reiniciar o container `app` e esperar 45 s | confirmado |
| F03-CT-11 | Deslogado, POST em `/eventos/:id/comprar` | 302 para `/entrar` |
| F03-CT-12 | POST direto de compra em rascunho | recusado; nenhum ingresso criado |
| F03-CT-13 | Evento com 2 vagas ocupadas: lotação para 1, depois para 2, depois para 3; nova compra | rejeitado, aceito, aceito; a compra seguinte é aceita |
| F03-CT-14 | Comprar a R$ 100,00, mudar para R$ 150,00, comprar de novo; consultar `preco_pago_centavos` no banco | 10000 e 15000 |

## Mapeamento

| Critério | Itens |
|---|---|
| F03-CA-01 | F03-CT-01, F03-CT-02 |
| F03-CA-02 | F03-CT-03, F03-CT-04 |
| F03-CA-03 | F03-CT-03 |
| F03-CA-04 | F03-CT-05, F03-CT-06 |
| F03-CA-05 | F03-CT-01, F03-CT-07 |
| F03-CA-06 | F03-CT-08 |
| F03-CA-07 | F03-CT-04, F03-CT-09, F03-CT-10 |
| X-F01-F03-01 | F03-CT-01, F03-CT-07, F03-CT-11 |
| X-F02-F03-01 | F03-CT-12 |
| X-F02-F03-02 | F03-CT-13 |
| X-F02-F03-03 | F03-CT-14 |
