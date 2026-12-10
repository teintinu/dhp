# Estrutura do repositório

## Raiz

```
projeto/
  01-gather/
    AGENTS.md      gerado por req_ajuda --gravar; só regra
    TODO.md        texto livre e opcional
    product/       negócio e glossário
    criteria/      critérios que decidem/ordenam
    rules/         regras e políticas acima das features
    features/      comportamento; integrations/ para provedor
    domain/        journeys/, scenarios/, test-cases/, personas/, entities/
    bands/         marca
    tmp/01-gather/  estado operacional ignorado pelo git
```

`01-gather/README.md` e qualquer README de pasta são proibidos. Não existe índice manual nem tabela de mapa em documento.

## Topo de arquivo

Todo documento começa com título e resumo `>` na segunda linha não vazia. `TODO.md` é a exceção.

Peso (`Importância`/`Prioridade`) existe só em feature e test-case. Arquivo não tem prioridade. Nos demais tipos a ordem é derivada.

## `product/`

| Arquivo | Responde |
|---|---|
| `product.md` | o que é, para quem, o que não é, pilares |
| `glossary.md` | termos (`term`), aliases e hierarquia |
| `precos.md` | modelo comercial do produto |

Regra que vale acima de feature fica em `rules/`, não em `product/`.

## `criteria/`

Um arquivo por família de critérios; um card `criterion` por critério. O critério decide, ordena ou classifica o resultado de uma feature. A feature o cita com `usa critério`.

## `rules/`

Um arquivo por família de regras; um card `rule` por restrição. Regra tem enunciado, escopo, origem e como verificar. Não tem quem/entra/sai.

## `features/`

```
features/
  integrations/
    integracao-google-maps.md
  planejar/
    planejar-rota.md
    demais-rotas.md
```

- card completo (`#`) em arquivo próprio quando precisa de tabela, variações ou bordas longas
- card compacto (`##`) dentro do arquivo da família no resto
- integração é card completo em `features/integrations/`, com `camada`
- variação declara `variacao-de` e não conta como feature separada
- cada família pode ter `## fora de escopo`; o mapa é derivado por ferramenta, não escrito no arquivo

## `domain/`

```
domain/
  journeys/      objetivo ponta a ponta
  scenarios/     episódios concretos
  test-cases/    verificação observável
  personas/      quem sente o problema
  entities/      lugares, veículos, trechos e objetos
```

Não existe `use case` nem `processo`. Jornada atravessa features; cenário é episódio; caso prova comportamento.

## `AGENTS.md`

Gerado por `req_ajuda --gravar`, no máximo ~20 linhas, só regra. Não contém índice de pastas e não é editado à mão. Para consultar gramática use `req_ajuda tipo=<tipo>`.

## `TODO.md`

Texto livre e opcional. O plugin só anexa linha normalizada em `## revisar`; `req_todo limpar` remove duplicata exata e referência `arquivo:linha` que deixou de existir. Não é lido como dado nem tem id, estado ou schema.

## `tmp/01-gather/`

Estado operacional ignorado pelo git:

- `revisao.json` — hash por arquivo e baseline da revisão incremental
- `baseline.json` — cobertura para `req_validate {portao:true}`
- `tmp-revisao.txt` — revisão de identificadores
- `MAP.md` — mapa derivado opcional

## `tmp/.req-backup/`

Backups de exclusão e mescla, um diretório por operação. Também ignorado pelo git.


## Git

Uma edição coerente = um commit: `features: ...`, `criteria: ...`, `rules: ...`, `domain: ...`, `product: ...`.
