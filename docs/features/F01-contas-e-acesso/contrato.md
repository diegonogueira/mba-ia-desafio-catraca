# F01: Contas e acesso (contrato)

## Pré-requisitos de ambiente

- Docker, Git, `curl` e Node.js LTS. Clone próprio do commit avaliado.
- Subir com `COMPOSE_PROJECT_NAME` e `CATRACA_PORT` próprios (ver `AGENTS.md`); `$WEB` = `$API` = `http://localhost:$CATRACA_PORT`.
- Contas da seed: `organizador.a@catraca.test` / `organizador-a-123`, `organizador.b@catraca.test` / `organizador-b-123`, `participante@catraca.test` / `participante-123`. Chave: `$KEY` = `catraca-parceiro-local`.
- Modo padrão, sem alterar atrasos do gateway. Telas podem ser exercitadas por navegador ou por HTTP com cookie de sessão.

## Itens

| Item | Como verificar | Resultado esperado |
|---|---|---|
| F01-CT-01 | Clone limpo, `./scripts/subir.sh` | termina com código 0 e `$WEB` responde 200, sem outro passo |
| F01-CT-02 | Criar conta nova em `/cadastro` | conta criada e usuário logado como participante |
| F01-CT-03 | Repetir o cadastro com o mesmo e-mail (mudando maiúsculas); depois com e-mail sem `@`; depois com nome vazio | rejeitados com mensagem; nenhuma conta nova |
| F01-CT-04 | Entrar com as três contas da seed; entrar com senha errada | as três entram; a senha errada é rejeitada com mensagem |
| F01-CT-05 | Sair e reutilizar o cookie antigo em `/organizador` | redireciona para `/entrar` |
| F01-CT-06 | `GET /organizador` sem sessão e como participante | 302 para `/entrar` e 403 |
| F01-CT-07 | POST em `/cadastro` com campo extra `papel=organizador` e abrir `/organizador` | 403: a conta é de participante |
| F01-CT-08 | `./scripts/derrubar.sh`; `curl $WEB`; `docker ps` | porta não responde e nenhum container do projeto rodando |
| F01-CT-09 | Subir de novo após derrubar e entrar com as contas da seed; contar usuários da seed no banco | sobe sem erro, credenciais funcionam, uma linha por conta |
| F01-CT-10 | `./scripts/gates.sh` com o produto no ar | código 0, saída mostra testes executados, o produto continua no ar e nenhum container dos gates sobra |

## Mapeamento

| Critério | Itens |
|---|---|
| F01-CA-01 | F01-CT-02, F01-CT-03 |
| F01-CA-02 | F01-CT-04, F01-CT-05 |
| F01-CA-03 | F01-CT-06, F01-CT-07 |
| F01-CA-04 | F01-CT-04, F01-CT-09 |
| F01-CA-05 | F01-CT-01, F01-CT-08, F01-CT-10 |
