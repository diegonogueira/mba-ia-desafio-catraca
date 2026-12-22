# F03: prova da trava contra venda acima da lotação

O teste `F03-CA-04`, em `tests/integration/concorrencia.test.ts`, dispara por HTTP 30 compras simultâneas para 5 vagas, em 20 eventos novos ao mesmo tempo. Ele passa com o `FOR UPDATE` de `travarEvento` e falha sem ele.

- **Data:** 2026-12-22, 11:39 (-03:00)
- **Commit:** `0844de3`, em clone descartável fora do repositório
- **Ambiente:** `docker-compose.gates.yml`, Postgres 18.7, Node 26.15.1
- **Comando**, nas duas execuções, depois de `docker compose -p catraca-f03-prova -f docker-compose.gates.yml build gates`:

```bash
docker compose -p catraca-f03-prova -f docker-compose.gates.yml run --rm -T gates sh -c \
  "sleep 4; node --test --test-reporter=spec --test-name-pattern='F03-CA-04' tests/integration/concorrencia.test.ts"
```

## Com a trava (código commitado)

```
✔ F03-CA-04: rajada de 30 compras para 5 vagas, em 20 eventos, vende exatamente 5 em cada (1772.755055ms)
ℹ tests 1
ℹ pass 1
ℹ fail 0
```

## Sem a trava

Única alteração, não commitada:

```diff
--- a/src/eventos/repo.ts
+++ b/src/eventos/repo.ts
@@ -30,7 +30,7 @@ export function carregarPublicado(db: Db, id: string): Promise<Evento | null> {
 export function travarEvento(tx: pg.PoolClient, id: string): Promise<Evento | null> {
-  return buscar(tx, id, 'FOR UPDATE');
+  return buscar(tx, id);
 }
```

Saída, com a lista `actual` completa e a `expected` (20 vezes 5, 25 e 5) omitida:

```
✖ F03-CA-04: rajada de 30 compras para 5 vagas, em 20 eventos, vende exatamente 5 em cada (2069.793404ms)
ℹ tests 1
ℹ pass 0
ℹ fail 1

  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
    actual: [ { aceitas: 9, esgotadas: 21, gravadas: 9 }, { aceitas: 7, esgotadas: 23, gravadas: 7 }, { aceitas: 6, esgotadas: 24, gravadas: 6 }, { aceitas: 7, esgotadas: 23, gravadas: 7 }, { aceitas: 6, esgotadas: 24, gravadas: 6 }, { aceitas: 9, esgotadas: 21, gravadas: 9 }, { aceitas: 7, esgotadas: 23, gravadas: 7 }, { aceitas: 6, esgotadas: 24, gravadas: 6 }, { aceitas: 7, esgotadas: 23, gravadas: 7 }, { aceitas: 7, esgotadas: 23, gravadas: 7 }, { aceitas: 9, esgotadas: 21, gravadas: 9 }, { aceitas: 7, esgotadas: 23, gravadas: 7 }, { aceitas: 7, esgotadas: 23, gravadas: 7 }, { aceitas: 8, esgotadas: 22, gravadas: 8 }, { aceitas: 8, esgotadas: 22, gravadas: 8 }, { aceitas: 7, esgotadas: 23, gravadas: 7 }, { aceitas: 8, esgotadas: 22, gravadas: 8 }, { aceitas: 6, esgotadas: 24, gravadas: 6 }, { aceitas: 8, esgotadas: 22, gravadas: 8 }, { aceitas: 7, esgotadas: 23, gravadas: 7 } ],
```

Sem a trava, os 20 eventos venderam além da lotação: de 6 a 9 ingressos para 5 vagas.
