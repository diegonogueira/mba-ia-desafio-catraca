# F07: Painel (spec)

Regras: R12, R05. Consome F02: gestão, lotação; F03: ingressos, vagas, preço pago; F04: estornados; F05: vendas da API; F06: check-ins.

## Decisões

- **Uma consulta agregada** sobre `ingressos`, com `count(*) FILTER` e `sum(...) FILTER` por status. Sem contadores gravados e sem filtro por canal.
- **Check-ins** conta `confirmed` com `checked_in_at` preenchido. Em evento cancelado vai a zero, porque os ingressos passam a `refunded`.
- **Receita** soma `preco_pago_centavos` dos `confirmed`, nunca o preço atual do evento.
- **Vagas disponíveis** usa `vagasDisponiveis` de F03, a mesma função da vitrine e da API.
- **Interface:** primeira seção da página de gestão, com os rótulos exatos do brief e receita em `R$ 0,00`. O espaço entre `R$` e o número é comum, não o inseparável do `Intl`, para que a busca por texto encontre.

## Interface

```ts
// src/painel/servico.ts
calcularPainel(db, evento): Promise<{ confirmados; pendentes; checkins; vagas; receitaCentavos; estornados }>
```
