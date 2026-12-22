# Catraca

Venda de ingressos para eventos pequenos. MVP construído por agentes a partir do [brief](docs/BRIEF.md): cada feature tem spec, plano e contrato, foi implementada por um subagente e aprovada por outro, que não a implementou.

## Como rodar

**Pré-requisitos:** Docker com Compose v2 e Git, em Linux ou macOS. Só o script do fluxo e a conferência da entrega usam Node.js no host.

| Ação | Comando |
|---|---|
| Subir tudo, com a seed | `./scripts/subir.sh` |
| Derrubar tudo | `./scripts/derrubar.sh` |
| Rodar os gates (tipos, lint, documentos e testes) | `./scripts/gates.sh` |

```bash
git clone https://github.com/diegonogueira/mba-ia-desafio-catraca.git && cd mba-ia-desafio-catraca && ./scripts/subir.sh
```

Nenhuma chave ou arquivo `.env` é necessário: o gateway é simulado. `derrubar.sh` preserva os dados. Para começar do zero, rode depois `docker compose down -v`.

Opcionais, com o produto no ar:

- `node scripts/fluxo-avaliador.mjs`: percorre por HTTP os passos 2 a 16 do fluxo do avaliador, com os atrasos reais do gateway. Leva pouco mais de 1 minuto.
- `node scripts/conferir-entrega.mjs`: confere relatórios, `estado.json` e a sobreposição dos PRs da wave paralela. Exige `gh` autenticado.

## Endereços

| | Endereço |
|---|---|
| Produto (`$WEB`) | http://localhost:8377 |
| API de parceiros (`$API`) | http://localhost:8377 (rotas em `/api/partner`) |
| Área de organizador | http://localhost:8377/organizador |

Se a 8377 estiver ocupada, use `CATRACA_PORT=9000 ./scripts/subir.sh`, e a mesma variável nos outros comandos.

## Credenciais

Contas locais, criadas pela seed:

| Quem | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.test` | `organizador-a-123` |
| Organizador B | `organizador.b@catraca.test` | `organizador-b-123` |
| Participante | `participante@catraca.test` | `participante-123` |

Chave de parceiro (`$KEY`, cabeçalho `X-Api-Key`): `catraca-parceiro-local`

```bash
curl -s -H "X-Api-Key: catraca-parceiro-local" http://localhost:8377/api/partner/events
```

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| Entrada dos agentes | [AGENTS.md](AGENTS.md) ([CLAUDE.md](CLAUDE.md) aponta para ele) |
| Brief, com as regras R01 a R13 | [docs/BRIEF.md](docs/BRIEF.md) |
| PRD: features, grafo, waves e critérios | [docs/PRD.md](docs/PRD.md) |
| Estado do projeto | [estado.json](estado.json) |

Cada pasta de feature tem `spec.md`, `plano.md`, `contrato.md` e os relatórios em `avaliacoes/`:

| Feature | Wave | Pasta | PR |
|---|---|---|---|
| F01 Contas e acesso | 1 | [docs/features/F01-contas-e-acesso](docs/features/F01-contas-e-acesso) | [#2](https://github.com/diegonogueira/mba-ia-desafio-catraca/pull/2) |
| F02 Eventos e vitrine | 2 | [docs/features/F02-eventos-e-vitrine](docs/features/F02-eventos-e-vitrine) | [#3](https://github.com/diegonogueira/mba-ia-desafio-catraca/pull/3) |
| F03 Compra e pagamento | 3 | [docs/features/F03-compra-e-pagamento](docs/features/F03-compra-e-pagamento) | [#4](https://github.com/diegonogueira/mba-ia-desafio-catraca/pull/4) |
| F04 Cancelamento | 4 | [docs/features/F04-cancelamento](docs/features/F04-cancelamento) | [#5](https://github.com/diegonogueira/mba-ia-desafio-catraca/pull/5) |
| F05 API de parceiros | 4 | [docs/features/F05-api-de-parceiros](docs/features/F05-api-de-parceiros) | [#7](https://github.com/diegonogueira/mba-ia-desafio-catraca/pull/7) |
| F06 Check-in | 4 | [docs/features/F06-check-in](docs/features/F06-check-in) | [#6](https://github.com/diegonogueira/mba-ia-desafio-catraca/pull/6) |
| F07 Painel | 5 | [docs/features/F07-painel](docs/features/F07-painel) | [#8](https://github.com/diegonogueira/mba-ia-desafio-catraca/pull/8) |

### Wave paralela

F04, F05 e F06 foram implementadas ao mesmo tempo, por três subagentes, cada um na sua branch e worktree. O primeiro commit de cada PR é anterior ao último dos outros (horários em UTC, 22/12/2026):

| PR | Primeiro commit | Último commit |
|---|---|---|
| [#5 Cancelamento](https://github.com/diegonogueira/mba-ia-desafio-catraca/pull/5/commits) | 14:48:04 | 14:50:58 |
| [#6 Check-in](https://github.com/diegonogueira/mba-ia-desafio-catraca/pull/6/commits) | 14:48:12 | 14:52:08 |
| [#7 API de parceiros](https://github.com/diegonogueira/mba-ia-desafio-catraca/pull/7/commits) | 14:48:44 | 14:52:44 |

A integração teve conflito em `src/eventos/gestao.ts` e `src/organizador/rotas.ts`, e um choque de comportamento: o aviso `Evento cancelado` (F04) aparecia junto com a mensagem do check-in (F06). O aviso agora dá lugar à resposta do check-in, com teste em `tests/integration/encontros.test.ts`.

## Decisões

**Stack.** Um app Fastify em TypeScript, com HTML renderizado no servidor, e Postgres. A mesma aplicação serve as telas, a API e o worker do gateway: há poucas peças para subir e um só lugar para cada regra. O servidor lê o banco a cada página, então recarregar mostra o estado real. Tudo roda em container.

**R07 sob concorrência.** A compra roda em uma transação que primeiro trava a linha do evento (`SELECT ... FOR UPDATE`), depois conta pendentes e confirmados e só então insere o ingresso. Compras do mesmo evento entram em fila, e cada uma enxerga as anteriores. Editar lotação, cancelar, fazer check-in e liquidar pagamento usam a mesma trava, sempre primeiro no evento. A vitrine e a API chamam a mesma função, `comprarIngresso`. Os gates disparam 30 compras para 5 vagas em 20 eventos novos a cada execução. Sem a trava, o mesmo teste vendeu de 6 a 9 ingressos por evento: a saída está em [prova-concorrencia.md](docs/features/F03-compra-e-pagamento/prova-concorrencia.md).

**Resposta assíncrona do gateway.** A compra grava o ingresso pendente e a cobrança na mesma transação, com o resultado e o horário da resposta definidos pelo gateway simulado, e responde na hora. Um worker busca as cobranças vencidas a cada 200 ms e só altera ingresso ainda pendente. Por isso a resposta que chega depois do cancelamento não tem efeito, e reiniciar o app não perde cobrança. Os atrasos ficam dentro das faixas do brief (2,1 a 4 s e 30,1 a 38 s), com folga para o worker. Do cartão, só os 4 últimos dígitos são gravados.

**Avaliação isolada.** Cada avaliação foi feita por um subagente novo do Claude Code, com contexto vazio. Ele recebeu o commit, o PRD e o contrato, trabalhou em um clone próprio com outra porta e outro projeto Docker, e foi instruído a não ler spec, plano nem PR. F01, F02, F03 e F07 foram avaliadas na branch, antes do merge. F04, F05 e F06 foram avaliadas na `main` com as três integradas, porque só ali os critérios de encontro podem ser exercitados.
