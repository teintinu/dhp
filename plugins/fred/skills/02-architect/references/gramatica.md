# Gramática dos artefatos

Todo artefato é um arquivo markdown em `02-architect/[<NN>-]<módulo>/[<NN>-]<tipo>/[<NN>-]<id>.md`, com `02-architect/README.md` guardando o índice de módulos cuja ordem das linhas define a numeração sequencial das pastas de módulo.

## Forma comum

Todo artefato começa com título e resumo `>`; depois vêm campos e seções. Não existe bloco nem campo de prioridade no markdown: a prioridade pertence à fase 01.

````md
# `<id>`

> <o que é, em uma frase>

**campo.** valor

## seção

conteúdo
````

- a primeira linha é `# \`<id>\`` e o `<id>` é igual apenas ao `<IDENTIFICADOR>` do arquivo — o `<PREFIXO_NUMERICO>-` (ex.: `01-pedidos/01-processes/01-abrir-pedido.md`) **não faz parte do identificador** em nenhum dos 3 níveis
- a segunda linha não vazia é o resumo `> ...`: obrigatório em todo arquivo de documentação
- não escreva `Importância`/`Prioridade` no markdown; a prioridade pertence à fase 01
- campos são linhas `**rótulo.** valor` antes da primeira seção
- seções são `## rótulo`
- tabelas usam `|` e o cabeçalho exato descrito abaixo
- `—` significa vazio
- `**módulo.**` é opcional; quando existe, precisa ser igual ao identificador do módulo (sem prefixo numérico)

O validador confere campos e seções obrigatórios, cabeçalho e mínimo de linhas das tabelas, identificador, unicidade por tipo, módulo, tipos de dado e referências.

## Ordenação de leitura e prefixos numéricos (não escritos no markdown)

Os prefixos numéricos (`<NN>-`) existem nos **3 níveis** apenas para facilitar a leitura das pastas e arquivos (sem efeito prático nem impacto nos identificadores):

- **Módulos (`<NN>-<módulo>/`)**: numeração sequencial contínua (`01-`, `02-`, `03-`...) seguindo a ordem das linhas em `README.md` (módulos mais importantes primeiro; plugins e configuração no final). Em empates ou ao incluir módulos faltantes, preserva-se primeiro a ordem existente e usa-se a prioridade herdada de `01-gather/` apenas para o que faltar.
- **Tipos (`01-processes/` .. `10-config/`)**: ordem fixa de leitura narrativa (`01-processes`, `02-ui`, `03-statements`, `04-queries`, `05-events`, `06-entities`, `07-types`, `08-roles`, `09-widgets`, `10-config`).
- **Arquivos (`<NN>-<id>.md`)**: numeração sequencial contínua por pasta herdada da prioridade de `01-gather/` (preservando ordem existente em empates).
- o `<PREFIXO_NUMERICO>` nunca entra no título `# \`<id>\``, no `README.md` nem nas referências em crase
- `arch_ordenar {acao:"listar"}` mostra o plano nos 3 níveis e `arch_ordenar {acao:"aplicar"}` (com `dry_run`) renumera pastas e arquivos sempre que precisar, sem alterar conteúdo nem quebrar referências
- não se escreve `Importância`/`Prioridade` em artefato nem no `TODO.md`
- `arch_status`, `arch_meta` e a revisão mostram a ordem herdada (`derivado: true`, `editavel: false`) e a origem nas features
- `arch_meta {acao:"normalizar", dry_run:true}` relata blocos manuais legados; aplicado, remove-os com relatório por arquivo
- `arch_meta definir` recusa editar prioridade/peso

## `## referências` em todo artefato

Ao final do arquivo, liste os identificadores que ele usa e o porquê:

````md
## referências

- `pedido` — o comando grava nesta entidade
- `pedido-aberto` — o evento que o comando dispara
````

- todo identificador citado precisa existir como artefato ou feature
- é a leitura rápida de dependências do arquivo; ausência gera aviso

## `README.md` — índice de módulos

```md
# 02-architect

> arquitetura conceitual da solução derivada de `01-gather/`.

## Módulos

| módulo | o que é | depende de | depende de fora |
|---|---|---|---|
| `pedidos` | registra o que o cliente comprou | `catalogo`, `contas` | `stripe` |

## Dependências externas

| dependência | tipo | o que fornece | quem usa |
|---|---|---|---|
| `stripe` | API | cobrança e estorno | `pedidos` |
```

- todo identificador entre crases; `—` quando vazio
- `depende de` e `quem usa` precisam bater dos dois lados
- o grafo de módulos é acíclico
- `tipo` de dependência externa é `API` ou `SDK`
- o arquivo é editado só por `arch_modules`

## `types/` — tipo do módulo

Campos: `base` obrigatório; opcionais `unidade padrão`, `unidades`, `conversão`, `features`.
Seções: `opções` (enum), `regras`, `formatação` (opcional) e `parse` (opcional).

```md
**base.** enum
**unidade padrão.** —
**unidades.** —
```

- `base`: `texto`, `inteiro`, `decimal`, `booleano`, `data`, `data-hora`, `enum` ou `composto`
- tipo `enum` exige `## opções` com as colunas `id | descrição | ícone sugerido`, pelo menos uma opção, ids únicos e nenhum campo vazio
- tipo `decimal` ou `inteiro` deve declarar `unidades` quando for medida; `unidade padrão` precisa estar entre elas
- `conversão` explica como o valor vira outra unidade ou moeda
- `## formatação` e `## parse` descrevem em conceito como o valor é exibido e interpretado (o código executável em `arktype` + `format`/`parse`/`convert` nasce na fase `03-prototype/src/data/types/*.ts`)
- o id do tipo é reutilizável por qualquer módulo

Tipos do núcleo, implícitos, não precisam de arquivo. Quando o módulo precisa restringir unidade ou formatação, declare um tipo em `types/` que reutiliza o nome do núcleo ou o especializa.

| Tipo | O que carrega |
|---|---|
| `texto`, `texto-longo` | texto simples; sem número, data ou medida |
| `booleano` | verdadeiro ou falso |
| `data`, `data-hora` | data ou instante, sempre com fuso quando for hora |
| `url`, `email` | texto com formato verificável |
| `inteiro`, `decimal` | número sem unidade; use só para contagem |
| `percentual` | 0 a 100, com unidade |
| `moeda` | valor + código de moeda (`BRL`, `USD`, `EUR`), formatável e conversível por taxa |
| `distancia` | `km`, `mi`, `m`; conversão fixa |
| `duracao` | `s`, `min`, `h`, `d`; conversão fixa |
| `peso` | `kg`, `g`, `t` |
| `volume` | `l`, `ml`, `m3` |
| `potencia` | `kW`, `MW` |
| `energia` | `kWh`, `MWh` |
| `velocidade` | `km/h`, `mph` |
| `temperatura` | `°C`, `°F` |
| `quantidade` | contagem inteira com unidade declarada |

Tipos de identificador também são implícitos: a entidade `pedido` cria `PedidoId`; `item-de-pedido` cria `ItemDePedidoId`.

## `entities/` — entidade

Campos: `tabela` obrigatório; opcional `features`.
Seções: `campos` obrigatória, `índices` opcional.

```md
**tabela.** pedidos.pedido
```

`## campos` — colunas `campo | tipo | obrigatório | o que guarda | validação`.

| Regra | O que significa |
|---|---|
| id | existe um campo `id-do-<entidade>` do tipo `<Entidade>Id` |
| atributo | campo local carrega o nome da entidade: `codigo-do-pedido`, `valor-total-do-pedido` |
| referência | `ref-para-<entidade>` do tipo `<Entidade>Id`; a entidade alvo precisa existir |
| tipo | precisa estar no núcleo, em `types/` ou ser `<Entidade>Id` |
| validação | obrigatória e concreta: faixa, tamanho, formato, regra de existência |
| obrigatório | `sim`, `não` ou `opcional` |

`## índices` — lista com nome e colunas:

```md
- `idx-pedido-por-status` — (`status-do-pedido`)
- `uidx-pedido-por-codigo` — único (`codigo-do-pedido`)
```

Toda coluna citada precisa existir em `## campos`.

## `statements/` — comando

Campos obrigatórios: `recebe`, `devolve`, `escreve em`.
Opcionais: `módulo`, `papéis`, `lê de`, `dispara`, `features`.
Seções: `entradas` e `efeito`.

`## entradas` — colunas `nome | tipo | obrigatório | o que é | validação`. Referência usa `ref-para-<entidade>` com tipo `<Entidade>Id`.

`## efeito` — prosa: o que muda, o que precisa ser verdade antes, o que não acontece.

`escreve em` precisa citar ao menos uma entidade.

## `events/` — evento

Campos obrigatórios: `disparado por`; opcionais `módulo`, `quem reage`, `features`.
Seções: `dados` e `quando acontece`.

`## dados` — colunas `campo | tipo | o que é | validação`.

## `queries/` — consulta

Campos obrigatórios: `lê de`, `devolve`; opcionais `módulo`, `papéis`, `recebe`, `features`.
Seção opcional: `filtros` com `filtro | tipo | o que faz | validação`.
Proibido: `escreve em`.

## `processes/` — processo

Campos obrigatórios: `inicia com`, `instâncias`, `duração`, `progresso`; opcionais `módulo`, `papéis`, `features`.
Seções: `variáveis` e `passos`.

- `instâncias`: `única` ou `uma por <chave>`
- `duração`: `memória`, `segundos`, `minutos`, `horas`, `dias` ou `meses`
- `progresso`: `status: \`a\` | \`b\`` (variável `status`) ou `percentual: \`variavel\``

`## variáveis` — colunas `variável | tipo | o que guarda | validação | quem preenche | evento ao mudar`.

- o tipo segue as mesmas regras dos campos de entidade
- `evento ao mudar` recebe evento existente ou `—`

`## passos` — colunas `passo | o que acontece | usa | muda`. `usa` cita statement, query ou evento; `muda` cita variáveis do processo.

## `roles/` — papel

Campos opcionais: `módulo`, `herda de`, `features`.
Seção `pode` — colunas `ação | alvo | onde`.

Ações: `iniciar`, `executar`, `consultar`, `ver`, `editar`, `configurar`, `receber`.
`onde`: `processo`, `statement`, `query`, `ui`, `config`, `widget`, `entidade` ou `campo`.

## `ui/` — superfície

Campos opcionais: `módulo`, `papéis`, `widgets`, `features`.
Seções obrigatórias: `ações`, `mostra`; opcional `edita`.

- `## ações` — `ação | tipo | alvo | papel`; `tipo` é `processo`, `statement` ou `query`
- `## mostra` — `bloco | de onde vem | como aparece`
- `## edita` — `campo | widget | regra`

## `config/` — configuração

Campos obrigatórios: `tipo`, `padrão`; opcionais `módulo`, `efeito`, `features`.
Seção opcional: `vale para`.

`tipo` segue as mesmas regras de tipo de dado.

## `widgets/` — widget

Campos obrigatórios: `precisa saber`; opcionais `módulo`, `mostra`, `permite`, `features`.
Seções obrigatórias: `dados`, `por que existe`.

`## dados` — colunas `dado | tipo | de onde vem | validação`.

## `**features.**` em qualquer artefato

Lista de identificadores de `01-gather/` que o artefato atende. Identificador desconhecido é aviso; feature do levantamento sem artefato aparece na cobertura de `arch_status`.

## Marcas de revisão `!!`, `@@`, `##`

`!!`, `@@` e `##` são comentários **inline**: aparecem sempre depois de texto na mesma linha. O texto antes é conteúdo; o texto depois do marcador é comentário. Nunca são reconhecidos no início da linha, mesmo com espaços antes; `##` inline não confunde com título markdown.

```md
lista mostra pedidos recentes !! trocar por mapa
papel do operador @@ conferir permissão
preço exibido ##revisar formatação
```

`arch_marca` lista essas marcas; `acao: concluir` remove só o marcador e o comentário, preservando o texto anterior. Se a linha ficar vazia, ela é removida. Uma rodada só termina com a lista vazia. `@@` também serve de allowlist inline para linguagem de solução.

## Diagramas Mermaid e ASCII

Cercas de código `mermaid` ou ASCII são permitidas em qualquer artefato e no `README.md` para clarificar a solução em conceito. O parser ignora o conteúdo da cerca: títulos, campos, tabelas, marcas e tokens dentro dela não criam seção, campo, referência nem marca. O diagrama não substitui os campos/seções obrigatórios e não pode introduzir tecnologia, framework, banco, fila ou implementação.
