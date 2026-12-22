# F05: API de parceiros (spec)

Regras: R02, R05, R06, R07. Consome F02: eventos; F03: compra, vagas, consulta. Provê: contrato fixo do brief.

## Decisões

- **Plugin Fastify** com prefixo `/api/partner`. A chave é conferida em `onRequest`, antes de o corpo ser lido, com comparação em tempo constante. Vale também para rota desconhecida sob o prefixo.
- **Chave** em `PARTNER_API_KEY`, com valor local definido no compose e documentado no README.
- **Corpo inválido** inclui JSON malformado, `Content-Type` errado e campos de tipo errado: tudo 422 `invalid_request`. A validação do corpo vem antes da busca do evento.
- **Mesma regra de venda:** a rota chama `comprarIngresso` com canal `api` e sem participante. Não há lógica de vaga aqui.
- **`startsAt`** em ISO 8601 com deslocamento `-03:00`. **`availableSeats`** vem de `listarAVenda`.
- Erros da API são sempre JSON no formato `{"error": "..."}`.
