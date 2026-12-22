# Catraca

Venda de ingressos para eventos pequenos. Projeto em construção: a porta de entrada é o [AGENTS.md](AGENTS.md).

A API de parceiros fica em `/api/partner` e exige o cabeçalho `X-Api-Key`. A chave vem de `PARTNER_API_KEY`; no ambiente local, o `docker-compose.yml` define `catraca-parceiro-local`.
