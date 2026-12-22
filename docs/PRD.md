# PRD: Catraca

A Catraca vende ingressos para eventos pequenos. As regras (R01 a R13), o gateway e a API estão em [BRIEF.md](BRIEF.md). Este PRD divide o brief em features, diz como elas se conectam e o que comprova cada conexão.

Identificadores: `F03-CA-02` é critério de aceite da feature F03; `X-F03-F05-01` é critério cross-feature em que F05 consome o que F03 provê.

## Features

| ID | Feature | Provê | Consome | Wave |
|---|---|---|---|---|
| F01 | Contas e acesso | sessão, papéis (`participante`, `organizador`), guarda da área de organizador, seed, layout, comandos de ambiente | nada | 1 |
| F02 | Eventos e vitrine | evento (dados, estado, dono), vitrine, página de gestão com seções, `carregarEventoDoDono` | F01: sessão, guarda, layout | 2 |
| F03 | Compra e pagamento | `comprarIngresso`, ingresso (status, código, preço pago), vagas, liquidação do gateway, "Meus ingressos" | F01: sessão do participante; F02: evento, vitrine, edição | 3 |
| F04 | Cancelamento | transição do evento para cancelado e dos ingressos para `refunded`/`cancelled` | F01: guarda; F02: evento e página de gestão; F03: ingressos e trava do evento | 4 |
| F05 | API de parceiros | três rotas do contrato fixo, vendas do canal `api` | F02: eventos à venda; F03: compra, vagas e consulta de ingresso | 4 |
| F06 | Check-in | marca de check-in (`checkedIn`) e mensagens de R10 | F01: guarda; F02: evento e página de gestão; F03: ingresso, código e status | 4 |
| F07 | Painel | números do evento na página de gestão | F02: página de gestão e lotação; F03: ingressos, vagas e preço pago; F04: estornados; F05: vendas da API; F06: check-ins | 5 |

## Grafo de dependências

```mermaid
graph LR
  F01 --> F02
  F01 --> F03
  F02 --> F03
  F01 --> F04
  F02 --> F04
  F03 --> F04
  F02 --> F05
  F03 --> F05
  F01 --> F06
  F02 --> F06
  F03 --> F06
  F02 --> F07
  F03 --> F07
  F04 --> F07
  F05 --> F07
  F06 --> F07
```

## Waves

| Wave | Features | Execução |
|---|---|---|
| 1 | F01 | sozinha |
| 2 | F02 | sozinha |
| 3 | F03 | sozinha |
| 4 | F04, F05, F06 | **em paralelo**, uma branch e um PR por feature |
| 5 | F07 | sozinha |

F04, F05 e F06 não dependem uma da outra: os estados do evento nascem em F02, e os status e a coluna de check-in do ingresso nascem em F03. Elas se encontram em produção, e esses encontros têm critérios próprios (seção "Encontros da wave 4").

## Critérios de aceite por feature

### F01: Contas e acesso

- **F01-CA-01** (R13): visitante cria conta de participante com nome, e-mail e senha; e-mail já usado ou dado inválido é rejeitado com mensagem.
- **F01-CA-02** (R13): participante e organizador entram com e-mail e senha e saem; depois de sair, a sessão não vale mais. Credencial errada é rejeitada.
- **F01-CA-03** (R13): visitante que abre a área de organizador vai para o login; participante recebe 403; o cadastro nunca cria organizador.
- **F01-CA-04**: a seed cria organizador A, organizador B e um participante, e roda de novo sem erro nem duplicação.
- **F01-CA-05**: um comando sobe tudo de um clone limpo, um derruba tudo e um roda os gates com testes automatizados.

### F02: Eventos e vitrine

- **F02-CA-01** (R01): criar e editar exigem nome, local, início no futuro, lotação inteira a partir de 1 e preço maior que zero; valor inválido é rejeitado com mensagem e nada é gravado.
- **F02-CA-02** (R02): evento nasce rascunho e fica fora da vitrine; depois de publicado, aparece.
- **F02-CA-03** (R04): cada evento tem página de gestão com URL própria, onde o dono edita e publica.
- **F02-CA-04** (R13): a lista da área de organizador só mostra eventos do próprio organizador, e a URL de gestão de evento de outro não exibe nenhum dado nem aceita operação.

### F03: Compra e pagamento

- **F03-CA-01** (R06, R08): a compra na vitrine nasce pendente sem esperar o gateway e, com final 0001, fica confirmada em até 5 segundos.
- **F03-CA-02** (R05, R08): pendente ocupa vaga; a recusa muda para recusado e libera a vaga.
- **F03-CA-03** (R07): sem vaga, a vitrine exibe `Ingressos esgotados`, no lugar da compra e como resposta à tentativa.
- **F03-CA-04** (R07): compras simultâneas nunca fazem as vagas ocupadas passarem da lotação.
- **F03-CA-05** (R09): "Meus ingressos" mostra evento, status e código de cada ingresso do participante logado, e só dele; o código é único.
- **F03-CA-06** (R06): cartão fora de 16 dígitos é rejeitado antes de criar ingresso.
- **F03-CA-07** (R08): o gateway simulado responde conforme o final do cartão, nas faixas de tempo do brief, sem chave real, e uma cobrança em andamento sobrevive ao reinício do produto.

### F04: Cancelamento

- **F04-CA-01** (R11): o dono cancela evento publicado; rascunho não pode ser cancelado e o cancelamento não tem volta.
- **F04-CA-02** (R11): em até 10 segundos, confirmados ficam estornados e pendentes ficam cancelados; recusados não mudam.
- **F04-CA-03** (R11): resposta do gateway posterior ao cancelamento não muda nenhum status.
- **F04-CA-04** (R11): evento cancelado não pode ser editado nem republicado, nem pela tela nem por requisição direta.

### F05: API de parceiros

- **F05-CA-01** (R06): as três rotas seguem o contrato fixo em campos, tipos e status HTTP.
- **F05-CA-02**: sem chave ou com chave inválida, as três rotas respondem 401 `unauthorized`, antes de qualquer outra verificação.
- **F05-CA-03** (R07): os erros da compra seguem a ordem 422, 404, 409, e ingresso inexistente responde 404 `ticket_not_found`.

### F06: Check-in

- **F06-CA-01** (R10): código inexistente ou de outro evento exibe `Ingresso inválido para este evento`.
- **F06-CA-02** (R10): ingresso pendente ou recusado exibe `Ingresso não confirmado`.
- **F06-CA-03** (R10): ingresso confirmado exibe `Entrada liberada` uma única vez; depois, `Ingresso já utilizado`, também com tentativas simultâneas.

### F07: Painel

- **F07-CA-01** (R12): a página de gestão mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados, todos zerados (e vagas igual à lotação) em evento sem vendas.
- **F07-CA-02** (R12, R13): só o dono vê os números; para qualquer outro, a página não exibe nenhum.

## Critérios cross-feature

Um ou mais por dependência do grafo.

- **X-F01-F02-01** (R13): com a sessão do organizador A vinda da seed, criar evento grava A como dono; com a sessão de B, o mesmo endereço responde 404 sem dados do evento.
- **X-F01-F03-01** (R09): a compra feita por conta recém-criada fica vinculada a ela: aparece em "Meus ingressos" dela e não no de outro participante. Visitante que tenta comprar vai para o login.
- **X-F02-F03-01** (R02): só evento publicado aceita compra; tentativa direta em rascunho é recusada sem criar ingresso.
- **X-F02-F03-02** (R03, R05): reduzir a lotação abaixo das vagas ocupadas é rejeitado, igual ou acima é aceito, e o novo valor vale para a compra seguinte.
- **X-F02-F03-03** (R03): mudar o preço do evento não altera o valor pago dos ingressos já comprados; a compra seguinte usa o novo.
- **X-F01-F04-01** (R13): organizador B, participante e visitante não conseguem cancelar evento de A por requisição direta.
- **X-F02-F04-01** (R02, R11): evento cancelado sai da vitrine, e a página de gestão dele deixa de oferecer edição e publicação.
- **X-F03-F04-01** (R05, R11): com um ingresso confirmado e um pendente, cancelar leva a estornado e cancelado; "Meus ingressos" mostra os novos rótulos, e a cobrança lenta que vence depois não altera nada.
- **X-F02-F05-01** (R02): evento criado na tela só aparece em `GET /events` depois de publicado, com `priceCents` e `startsAt` iguais aos cadastrados.
- **X-F03-F05-01** (R05, R06): compra pela API ocupa vaga imediatamente (`availableSeats` cai) e, com o evento lotado, a vitrine exibe `Ingressos esgotados`; recusada, a vaga volta.
- **X-F03-F05-02** (R07): em evento novo de lotação 5, 30 compras simultâneas pela API dão exatamente 5 respostas 202 e 25 respostas 409; vale em rodadas repetidas.
- **X-F03-F05-03** (R09): ingresso comprado na vitrine é consultado pela API com o mesmo código e status.
- **X-F01-F06-01** (R13): organizador B, participante e visitante não fazem check-in em evento de A por requisição direta.
- **X-F02-F06-01** (R04, R10): o check-in é feito na página de gestão do evento, e código válido de um evento é inválido em outro.
- **X-F03-F06-01** (R09, R10): o código mostrado em "Meus ingressos" libera a entrada depois da confirmação, e não antes.
- **X-F02-F07-01** (R04, R05, R12): o painel aparece na página de gestão, e mudar a lotação muda Vagas disponíveis.
- **X-F03-F07-01** (R03, R12): após vendas a preços diferentes, a Receita soma o valor pago em cada compra confirmada; pendentes e recusados não entram.
- **X-F04-F07-01** (R11, R12): após cancelar, Confirmados, Pendentes, Check-ins, Vagas disponíveis e Receita ficam zerados e Estornados conta os que estavam confirmados, inclusive os que passaram pelo check-in.
- **X-F05-F07-01** (R12): vendas pela API entram em Confirmados, Pendentes, Vagas disponíveis e Receita como as da vitrine.
- **X-F06-F07-01** (R10, R12): cada `Entrada liberada` soma 1 em Check-ins; tentativas negadas não somam, e Confirmados não muda.

### Encontros da wave 4

Features sem dependência entre si, mas que atuam sobre o mesmo evento ou ingresso.

- **X-F04-F05-01** (R02, R11): evento cancelado sai de `GET /events`; comprar responde 404 `event_not_available`; ingressos vendidos pela API aparecem como `refunded` ou `cancelled` na consulta.
- **X-F04-F06-01** (R10, R11): em evento cancelado, o código de ingresso estornado resulta em `Evento cancelado`, e código de outro evento continua `Ingresso inválido para este evento`.
- **X-F05-F06-01** (R09, R10): ingresso vendido pela API passa pelo check-in com o `code` da resposta, e a consulta passa a mostrar `checkedIn: true` sem mudar o `status`.

## Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual.
- Cadastro de organizador pelo produto.
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso pelo participante.
- Atualização em tempo real: recarregar a página basta.
- Escolha de fuso: o produto usa `America/Sao_Paulo`.
- Regra para evento já iniciado (encerrar vendas, bloquear check-in): o brief não pede.
