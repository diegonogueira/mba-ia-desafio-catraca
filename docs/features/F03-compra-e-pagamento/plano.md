# F03: Compra e pagamento (plano)

1. Migration `003_ingressos.sql`.
2. Gateway simulado: resultado e atraso por final do cartão, com testes unitários.
3. `comprarIngresso`, vagas e geração de código.
4. Worker de liquidação, ligado ao ciclo de vida do app.
5. Regra de lotação mínima na edição (R03).
6. Compra na página do evento, `Ingressos esgotados` na vitrine, "Meus ingressos".
7. Testes: rajada em 20 eventos, compra × redução de lotação, recusa libera vaga, preço pago.
8. Prova negativa: rodar a rajada sem a trava, registrar a falha e restaurar.
