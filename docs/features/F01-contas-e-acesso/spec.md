# F01: Contas e acesso (spec)

Regras: R13. Consome: nada. Provê: sessão, papéis, guarda, seed, layout e harness.

## Decisões

- **Processo:** um app Fastify em TypeScript, executado direto pelo Node LTS (remoção nativa de tipos; `tsc --noEmit` só verifica). Compose com dois serviços: `db` (Postgres, sem porta no host) e `app`.
- **Subida:** `scripts/subir.sh` faz build e `docker compose up -d --wait`. O app aplica migrations, roda a seed e só então escuta; `/saude` alimenta o healthcheck.
- **Derrubada:** `docker compose down --remove-orphans`. O volume do banco fica, então a seed roda de novo sobre dados existentes.
- **Gates:** `docker-compose.gates.yml`, em projeto Compose separado, com Postgres em memória. Tipos, lint, documentos e testes rodam em paralelo; os containers são removidos ao final, inclusive em falha.
- **Migrations:** `src/db/migrations/NNN_nome.sql`, aplicadas em ordem, uma vez, sob advisory lock.
- **Senha:** scrypt com sal por usuário. **Sessão:** token aleatório em cookie `httpOnly`, `SameSite=Lax`; no banco fica só o hash dele. Sair apaga a sessão.
- **Requisição de outra origem:** POST de formulário com `Origin` diferente do host, inclusive `null`, responde 403. Sem o cabeçalho, é aceito. As rotas `/api/` ficam de fora: não usam cookie.
- **Login único** em `/entrar` para os dois papéis. O cadastro grava sempre `participante`.

## Modelo

`usuarios(id, nome, email único em minúsculas, senha_hash, papel)`, `sessoes(token_hash, usuario_id, expira_em)`.

## Rotas

`GET /` (página inicial, vazia até a vitrine de F02), `GET|POST /cadastro`, `GET|POST /entrar`, `POST /sair`, `GET /organizador` (lista vazia até F02), `GET /saude`.

## Interface para as outras features

```ts
// src/auth/guardas.ts
req.usuario: Usuario | null                 // preenchido em toda requisição
exigirOrganizador(req, reply)               // visitante -> 302 /entrar; participante -> 403
exigirParticipante(req, reply)              // visitante -> 302 /entrar; organizador -> 403
// src/ui/html.ts
html`...`                                   // escapa toda interpolação
// src/ui/layout.ts
pagina(req, titulo, corpo)                  // cabeçalho com navegação por papel
responderHtml(reply, html, status?)          // envia a página
responderErro(req, reply, status, titulo, mensagem)
// src/http/campos.ts
campo(req.body, nome): string               // ausente ou repetido vira ''
// src/organizador/rotas.ts                 // rotas registradas aqui já passam pela guarda
// src/db/tx.ts
emTransacao(pool, async (tx) => ...)
```
