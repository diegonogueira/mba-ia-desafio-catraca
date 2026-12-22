# AGENTS.md: Catraca

Porta de entrada dos agentes. Leia antes de qualquer tarefa.

## Comandos

| Ação | Comando |
|---|---|
| Subir tudo, com a seed | `./scripts/subir.sh` |
| Derrubar tudo | `./scripts/derrubar.sh` |
| Gates (tipos, lint, testes, documentos) | `./scripts/gates.sh` |
| Fluxo do avaliador, passos 2 a 16 (exige Node no host e o produto no ar) | `node scripts/fluxo-avaliador.mjs` |
| Conferência da entrega: relatórios, estado e PRs da wave paralela (exige Node, Git e `gh` autenticado) | `node scripts/conferir-entrega.mjs` |

Os três primeiros só exigem Docker. O produto e a API ficam em `http://localhost:8377`. Para rodar outra cópia ao mesmo tempo (worktree, avaliação), defina as duas variáveis em **todos** os comandos:

```bash
COMPOSE_PROJECT_NAME=catraca-f04 CATRACA_PORT=8404 ./scripts/subir.sh
```

## Mapa dos artefatos

| O quê | Onde |
|---|---|
| Regras do produto (R01 a R13), gateway e API | `docs/BRIEF.md` |
| PRD: features, grafo, waves e critérios | `docs/PRD.md` |
| Spec, plano e contrato de cada feature | `docs/features/F0X-*/{spec,plano,contrato}.md` |
| Relatórios de avaliação | `docs/features/F0X-*/avaliacoes/` |
| Estado do projeto | `estado.json` |
| Código e testes | `src/`, `tests/` |

## Regras do projeto

1. O brief vence. Não crie comportamento que ele não pede.
2. **Uma trava só.** Toda operação que muda vaga, ingresso ou estado do evento roda em transação e trava primeiro a linha do evento (`SELECT ... FOR UPDATE`). Depois disso, mexe nos ingressos.
3. Status do ingresso só muda pela liquidação do gateway (a partir de `pending`) ou pelo cancelamento do evento.
4. Números de vagas e do painel são calculados dos ingressos. Não crie contadores.
5. Toda rota da área de organizador passa pela guarda e por `carregarEventoDoDono`. Evento de outro responde 404 sem dados.
6. Todo HTML sai pela função `html`, que escapa valores.
7. Número de cartão nunca é gravado inteiro nem vai para o log.
8. Dependências com versão exata no `package.json`.
9. Datas em `America/Sao_Paulo`; dinheiro em centavos inteiros.
10. Atraso do gateway só muda por variável de ambiente nos testes. O modo padrão segue o brief.

## Fluxo de trabalho

1. Leia `estado.json`, a seção da feature no PRD e spec, plano e contrato dela.
2. Trabalhe na branch `feat/F0X-nome`. A `main` só recebe PR, com merge commit.
3. Escreva testes junto do código. Rode os gates antes de abrir o PR.
4. **Quem implementa não avalia.** Um agente de contexto vazio exercita o contrato e grava `avaliacoes/AAAA-MM-DD-NN-<commit>.md`.
5. Relatório commitado não é alterado. Reprovou: corrija e peça nova avaliação, em arquivo novo.
6. Atualize `estado.json` com o status e o relatório mais recente.

### Formato do relatório

Cabeçalho com data, commit avaliado, ferramenta, modelo e ambiente; uma tabela `| Item | Veredito | Evidência |` com todo item do contrato (`APROVADO` ou `REPROVADO`); evidências em blocos de saída; e uma última linha `Resultado: APROVADO` ou `Resultado: REPROVADO`.
