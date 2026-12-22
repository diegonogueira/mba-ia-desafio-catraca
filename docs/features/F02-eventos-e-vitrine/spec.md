# F02: Eventos e vitrine (spec)

Regras: R01, R02, R04, R13 (R03 fecha em F03). Consome F01: sessão, guarda, layout. Provê: evento, vitrine, página de gestão.

## Decisões

- **Estado do evento:** coluna `status` com `rascunho`, `publicado` e `cancelado`. O valor `cancelado` já existe aqui; quem faz a transição é F04.
- **IDs:** `evt_` + 10 caracteres aleatórios.
- **Datas:** entrada `datetime-local`, interpretada em `America/Sao_Paulo`, gravada em `timestamptz`.
- **Preço:** campo de texto em reais, aceita `100`, `100,00`, `100.00` e `1.000,00`; gravado em centavos inteiros.
- **Validação no servidor.** Os formulários não bloqueiam o envio, para que a mensagem do servidor apareça. Erro responde 422 com o formulário preenchido.
- **Gestão:** a página é o cabeçalho do evento mais uma lista de seções. F04, F06 e F07 acrescentam seções sem reescrever a página.
- **Limites:** nome até 120 caracteres e local até 200, sem caracteres de controle; lotação e preço em centavos até 2.147.483.647 (`integer`); início até o ano 2100.
- **Dono:** `carregarEventoDoDono` filtra por id e dono na mesma consulta. Não encontrado e evento de outro têm a mesma resposta 404.
- **Edição e publicação** travam a linha do evento e conferem o estado depois da trava. Editar evento cancelado, publicar cancelado ou republicar publicado: 409 com mensagem, sem efeito.

## Modelo

`eventos(id, organizador_id, nome, inicio, local, lotacao >= 1, preco_centavos > 0, status, criado_em)`.

## Rotas

| Rota | Efeito |
|---|---|
| `GET /` | vitrine: só `publicado` |
| `GET /eventos/:id` | página pública; 404 se não estiver publicado |
| `GET /organizador` | lista dos próprios eventos |
| `GET /organizador/eventos/novo`, `POST /organizador/eventos` | criar rascunho |
| `GET /organizador/eventos/:id` | página de gestão |
| `POST /organizador/eventos/:id/editar`, `/publicar` | editar, publicar |

## Interface para as outras features

```ts
// src/eventos/repo.ts
type Evento = { id; organizadorId; nome; inicio: Date; local; lotacao; precoCentavos; status }
carregarEventoDoDono(db, id, organizadorId): Promise<Evento | null>
carregarPublicado(db, id): Promise<Evento | null>
travarEvento(tx, id): Promise<Evento | null>          // SELECT ... FOR UPDATE
travarEventoDoDono(tx, id, organizadorId): Promise<Evento | null>
listarPublicados(db): Promise<Evento[]>
// src/eventos/gestao.ts
type ResultadoGestao = { valores? }                   // cada feature acrescenta o seu campo opcional
type SecaoGestao = (ctx: { db; evento } & ResultadoGestao) => Html | false | Promise<Html | false>
secoes: SecaoGestao[]                                 // uma linha por seção, na ordem de exibição
comEvento(pool, tratar)                               // handler de /organizador/eventos/:id...; 404 se não for do dono
renderizarGestao(db, req, reply, evento, { status?, erros?, ...ResultadoGestao })
responderConflito(pool, req, reply, evento, mensagem) // 409, com o evento relido
```

As rotas de gestão de cada feature são registradas em `src/organizador/rotas.ts`, dentro da guarda.
