# Gramática dos artefatos

Todo artefato é um arquivo markdown em `02-architect/<módulo>/<pasta>/<id>.md`, com um módulo à parte: `02-architect/README.md` guarda o índice.

## Forma comum

Todo artefato começa com título, resumo `>` e o bloco `Importância`/`Prioridade`; depois vêm campos e seções.

````md
# `<id>`

> <o que é, em uma frase>

```
Importância: 1
Prioridade : 1
```

**campo.** valor

## seção

conteúdo
````

- a primeira linha é `# \`<id>\`` e o id é igual ao nome do arquivo
- a segunda linha não vazia é o resumo `> ...`: obrigatório em todo arquivo de documentação
- o bloco de prioridade vem em seguida, em três crases
- campos são linhas `**rótulo.** valor` antes da primeira seção
- seções são `## rótulo`
- tabelas usam `|` e o cabeçalho exato descrito abaixo
- `—` significa vazio
- `**módulo.**` é opcional; quando existe, precisa ser igual à pasta

O validador confere campos e seções obrigatórios, cabeçalho e mínimo de linhas das tabelas, identificador, unicidade por tipo, módulo, tipos de dado e referências.

## Prioridade e importância

Todo artefato tem o bloco, inclusive o `TODO.md`. Só `README.md` e `AGENTS.md` não têm.

````md
```
Importância: 3
Prioridade : 2
```
````

- `produto = importância × prioridade`; 0 significa sem prioridade
- o valor de um artefato é o **maior** entre as features citadas em `**features.**`: a maior importância e a maior prioridade, aplicadas separadamente
- `arch_write`, `arch_write_lote` e `arch_patch` já aplicam esse maior valor ao gravar
- `arch_meta` ação `herdar` recalcula todos e `normalizar` escreve o padrão 1 onde falta
- `arch_meta` ação `definir` muda um arquivo; `README.md` e `AGENTS.md` são recusados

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
Seções: `opções` (enum) e `regras`.

```md
**base.** enum
**unidade padrão.** —
**unidades.** —
```

- `base`: `texto`, `inteiro`, `decimal`, `booleano`, `data`, `data-hora`, `enum` ou `composto`
- tipo `enum` exige `## opções` com as colunas `id | descrição | ícone sugerido`, pelo menos uma opção, ids únicos e nenhum campo vazio
- tipo `decimal` ou `inteiro` deve declarar `unidades` quando for medida; `unidade padrão` precisa estar entre elas
- `conversão` explica como o valor vira outra unidade ou moeda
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

Tipos de identificador também são implícitos: a entidade `posto` cria `PostoId`; `sessao-de-recarga` cria `SessaoDeRecargaId`.

## `entities/` — entidade

Campos: `tabela` obrigatório; opcional `features`.
Seções: `campos` obrigatória, `índices` opcional.

```md
**tabela.** abastecer.posto
```

`## campos` — colunas `campo | tipo | obrigatório | o que guarda | validação`.

| Regra | O que significa |
|---|---|
| id | existe um campo `id-do-<entidade>` do tipo `<Entidade>Id` |
| atributo | campo local carrega o nome da entidade: `nome-do-posto`, `preco-da-gasolina-no-posto` |
| referência | `ref-para-<entidade>` do tipo `<Entidade>Id`; a entidade alvo precisa existir |
| tipo | precisa estar no núcleo, em `types/` ou ser `<Entidade>Id` |
| validação | obrigatória e concreta: faixa, tamanho, formato, regra de existência |
| obrigatório | `sim`, `não` ou `opcional` |

`## índices` — lista com nome e colunas:

```md
- `idx-posto-por-municipio` — (`municipio-do-posto`)
- `uidx-posto-por-codigo` — único (`codigo-do-posto`)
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

Uma linha que começa com `!!`, `@@` ou `##` sem espaço é uma marca de revisão deixada no arquivo, não documentação. `##` com espaço é título e não conta.

```md
!! trocar a lista por mapa
@@ conferir o papel do operador
##revisar este preço
```

`arch_marca` lista essas marcas; depois de cumprir, `acao: concluir` remove a linha. Uma rodada só termina com a lista vazia.
