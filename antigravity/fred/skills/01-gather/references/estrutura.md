# Estrutura do repositório

## Ordem por prefixo

Toda pasta e todo arquivo de leitura tem um prefixo ordinal: `01-`, `02-`, `03-`… A largura começa em **dois dígitos** e cresce sozinha quando a pasta passa de 99 itens (`100-`, `101-`…). O prefixo é a ordem de leitura; não existe `Importância` nem `Prioridade` dentro do arquivo.

Quem mantém a ordem é `req_ordenar`:

- `listar` mostra a ordem atual, lacunas e largura;
- `renumerar` refaz `01..N` e cresce a largura quando precisa;
- `mover` coloca um item `antes`, `depois` ou `entre` outros, renumerando os irmãos e reescrevendo os links relativos.

## Raiz

```
projeto/
  01-gather/
    AGENTS.md              gerado por req_ajuda --gravar; não tem prefixo
    TODO.md                texto livre; não tem prefixo
    01-product/            por quê, escopo, glossário, privacidade
    02-features/           o que o produto faz
    03-criteria/           o que decide, ordena ou classifica
    04-rules/              o que vale acima de qualquer feature
    05-domain/             quem, onde, a jornada, o episódio, a verificação
    06-brand/              marca e material de identidade
    tmp/01-gather/         estado operacional ignorado pelo git
```

`01-gather/README.md` e qualquer README de pasta são proibidos. Não existe índice manual nem tabela de mapa em documento.

## Um arquivo por card

Todo card vive em **um arquivo próprio**, com prefixo ordinal e o id no nome: `02-receber-promocao.md`. O primeiro arquivo de uma pasta pode ser o arquivo da família (`01-parceria.md`), com título, resumo, introdução e `## fora de escopo`; os cards vêm depois.

Todo documento começa com título e resumo `>` na segunda linha não vazia. `TODO.md` é a exceção.

## `01-product/`

```
01-product/
  01-produto.md
  02-glossary/
    01-glossario.md
    02-assinante.md
  03-privacidade-e-qualidade.md
  04-dependencias-externas.md
  05-prd/                legado em absorção; não recebe card novo
```

`produto.md` não tem card e é a única prosa contínua permitida. Tudo nele responde ao problema; nada de versão, fase, índice, anexo, roadmap ou "próximos passos". O glossário é uma pasta de termos, um `term` por arquivo.

## `02-features/`

```
02-features/
  01-conta/
    01-conta.md            arquivo da família: resumo e fora de escopo
    02-criar-conta.md
    03-entrar-sem-conta.md
  05-integrations/
    01-integracao-google-maps-fe.md
```

- um card (`#`) por arquivo, ordenado pelo peso que a feature tinha na migração
- integração é card completo em `02-features/<NN>-integrations/`, com `camada`
- variação declara `variacao-de` e não conta como feature separada
- relações com outras features são citações em crase no texto; não há `depende de`, `features` nem `features relacionadas`
- `## fora de escopo` existe uma vez por família, no arquivo da família, nunca repetido em cada card
- o mapa é derivado por ferramenta, não escrito no arquivo

## `03-criteria/` e `04-rules/`

Um arquivo por família ou por card, com prefixo. Critério decide, ordena ou classifica e é citado pela feature com `usa critério`. Regra tem enunciado e como verificar; não tem quem/entra/sai, lista de escopo nem origem histórica.

## `05-domain/`

```
05-domain/
  01-personas/     um arquivo por persona
  02-entities/     um arquivo por entidade, lugar ou evento
  03-journeys/     uma pasta por família de jornadas, um card por arquivo
  04-scenarios/    uma pasta por família de cenários, um card por arquivo
  05-test-cases/   uma pasta por tema, um caso por arquivo
```

Não existe `use case` nem `processo`. Jornada atravessa features; cenário é episódio; caso prova comportamento.

## `06-brand/`

Arquivos de marca e identidade, numerados na ordem de leitura. Não entram cards de requisito aqui.

## `AGENTS.md`

Gerado por `req_ajuda --gravar`, no máximo ~20 linhas, só regra. Não contém índice de pastas e não é editado à mão. Para consultar gramática use `req_ajuda tipo=<tipo>`.

## `TODO.md`

Texto livre e opcional. O plugin só anexa linha normalizada em `## revisar`; `req_todo limpar` remove duplicata exata e referência `arquivo:linha` que deixou de existir. Não é lido como dado nem tem id, estado ou schema.

## `tmp/01-gather/`

Estado operacional ignorado pelo git:

- `revisao.json` — hash por arquivo e baseline da revisão incremental
- `baseline.json` — cobertura para `req_validate {portao:true}`
- `MAP.md` — mapa derivado opcional

## `tmp/.req-backup/`

Backups de exclusão e mescla, um diretório por operação. Também ignorado pelo git.

## Auditoria

`/auditar` lê o repositório sem alterar nada e devolve cada trecho que não descreve o problema com `arquivo:linha`, motivo e destino. Peso escrito no conteúdo, seção numerada, versão, fase, índice, anexo, glossário paralelo, mapa manual, `features`, `features relacionadas`, `depende de`, `escopo`, `origem`, `fontes` e "fora de escopo" repetido são erros; linguagem de solução é aviso para traduzir ao problema.

## Git

Uma edição coerente = um commit: `features: ...`, `criteria: ...`, `rules: ...`, `domain: ...`, `product: ...`.
