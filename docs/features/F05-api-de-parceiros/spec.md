# F05: API de parceiros (spec)

Regras: R02, R05, R06, R07. Consome F02: eventos; F03: compra, vagas, consulta. Provê: contrato fixo do brief.

## Decisões

- **Plugin Fastify** com prefixo `/api/partner`. A chave é conferida em `onRequest`, antes de o corpo ser lido, com comparação em tempo constante. Vale também para rota desconhecida sob o prefixo.
- **Chave** em `PARTNER_API_KEY`, com valor local definido no compose e documentado no README. Sem a variável, o app não sobe.
- **Corpo inválido** inclui JSON malformado, `Content-Type` ausente ou diferente de `application/json`, corpo acima de 1 MiB e campos de tipo errado: tudo 422 `invalid_request`. A validação do corpo vem antes da busca do evento.
- **Mesma regra de venda:** a rota chama `comprarIngresso` com canal `api` e sem participante. Não há lógica de vaga aqui.
- **`startsAt`** em ISO 8601 com o deslocamento de `America/Sao_Paulo` na data (hoje, `-03:00`). **`availableSeats`** vem de `listarAVenda`.
- Erros da API são sempre JSON no formato `{"error": "..."}`. Rota ou método desconhecido sob o prefixo: 404 `not_found`. Falha interna: 500 `internal_error`.
- **Id impossível na URL** (longo demais ou com `%` mal formado) é recusado pelo Fastify antes das rotas, com 400 ou 414. `ajustarUrlDaApi` troca o trecho por `_` nos endereços da API, para a resposta sair pela rota, na ordem do contrato. As páginas seguem com o comportamento padrão.
- **Sessão e origem** não se aplicam: a chave é a única autenticação.
- **Log:** a recusa do corpo não é registrada, porque a mensagem do erro cita trechos dele, com o cartão.
