# Gramática

O validador confere títulos, campos e marcadores. Use exatamente estas formas.

## Topo de todo arquivo

Todo arquivo de `01-gather/`, inclusive README, AGENTS, TODO e `bands/`, começa assim:

````markdown
# `identificador` ou # título

> o que este arquivo é, em uma frase
````

- o resumo `>` é a segunda linha não vazia e diz o que o arquivo faz
- arquivo **não tem prioridade própria**: a prioridade vive nos identificadores
- `Importância` e `Prioridade` são números maiores ou iguais a zero; o padrão é 1
- `produto = prioridade × importância` ordena o trabalho; 0 significa sem prioridade

## Prioridade por identificador

Cada bloco com identificador (`# \`id\`` ou `## \`id\``) tem descrição e prioridade logo abaixo do título:

````md
## `caso-lider-ve-todos`
> O líder do comboio pode ver todos os veículos, participantes e a localização de cada veículo.
> Importância: 1 Prioridade: 1

dado que ...
````

- a primeira linha `>` é a descrição; a segunda é `Importância` e `Prioridade`
- a descrição conta resumidamente **por que o identificador existe** (o problema que resolve ou o uso que habilita), de forma ampla; não cita persona nem cenário
- persona: o uso do produto (`usa o navegador de GPS para viagens longas`) ou o papel (`Exemplo de usuário guia de turismo.`)
- o identificador é a unidade de prioridade; arquivos sem identificador não têm prioridade
- `req_meta` lista e define por `id`; `normalizar` preenche o padrão 1 e deriva a descrição quando consegue
- falta de descrição ou de prioridade no card é aviso

## Card completo

Arquivo próprio, começa com `#` e usa seções:

````markdown
# `pesquisar-localizacao`

> frase curta que diz o que a feature resolve

```
Importância: 1
Prioridade : 1
```

## história
## quem usa
## entra
## sai
## variações
## bordas
## depende de
## fora de escopo
## Perguntas abertas
````

Obrigatórios: `história`, `quem usa`, `entra`, `sai`.

## Card de integração

Arquivo próprio em `features/integracoes/`, começa com `#` e usa seções:

````markdown
# `integracao-<provedor>`

> o que a integração entrega e o que não entrega

```
Importância: 1
Prioridade : 1
```

## descrição
## história
## url
## pricing
## licenciamento
## sdk
## features relacionadas
## variações
## bordas
## fora de escopo
## Perguntas abertas
````

Obrigatórios: `descrição`, `url`, `pricing`, `licenciamento` e `features relacionadas`. `história`, `variações` e `bordas` completam o comportamento. `sdk` só existe quando a integração oferece SDK.

`## url` contém pelo menos um link `http(s)`. `## pricing` pode ter texto livre e tabela; não fica vazio. Agrupe o pricing com `###`, nunca com `##`, porque `##` abre outra seção. `## licenciamento` responde o que os termos permitem guardar, cachear, redistribuir e atribuir; não fica vazio. `## sdk`, quando existir, declara as linguagens suportadas. `## features relacionadas` tem uma feature por linha, com identificador em crase; toda feature citada existe e é feature.

O arquivo da integração carrega o próprio `## Mapa da família`, com uma linha para o identificador.

## Card compacto

Dentro do arquivo da família, começa com `##` e usa rótulos em negrito:

```markdown
## `registrar-abastecimento`

**história.** ...
**entra.** ...
**sai.** ...
**bordas.** ...
```

Obrigatórios: `**história.**` e `**sai.**`. Recomendados: `**entra.**` e `**bordas.**`.

Rótulos são literais: minúsculos, com ponto final.

## Cenário

```markdown
## `maria-planeja-umuarama-niteroi`

**quem.** `maria`
**onde.** ...
**o que acontece.** ...
**o que a pessoa faz.** ...
**o que se espera.** ...
**se der errado.** ...
**features.** `planejar-rota`, `comparar-rotas`
**deriva de.** `maria-planeja-umuarama-niteroi` | —
```

Obrigatórios: `quem`, `onde`, `o que acontece`, `o que se espera`. `deriva de` é obrigatório quando o cenário não é base.

## Caso de teste

```markdown
## `caso-desvio-por-granada`

cenário: `pr-444-fechada-no-km-21`
feature: `rota-alternativa`

dado que `maria-planeja-umuarama-niteroi`
quando `pr-444-fechada-no-km-21`
então recomendar a rota por `granada`
e mostrar o custo do desvio
```

Obrigatórios: `dado`, `quando`, `então`. `cenário` e `feature` são recomendados e alimentam a matriz de rastreabilidade.

## Perguntas abertas

```markdown
## Perguntas abertas

- `revisar-duplicacao-de-relevancia` — decidir se o card de busca absorve o critério. impacto: médio.
```

Um item por linha: `-` + identificador em crase + travessão + texto + `impacto:` (`alto`, `médio`, `baixo`).

Resolvida vira `## Perguntas resolvidas` com `- \`id\` — resposta`.

## fora de escopo

```markdown
## fora de escopo

- item que não será feito nesta família ou release
```

## Flags

```markdown
| Flag | Efeito | Onde aparece |
|---|---|---|
| `mapas-offline` | permite baixar região | `baixar-mapa` |
```

Toda flag citada no card precisa existir em `features/flags.md`.

## Mapa da família

```markdown
## Mapa da família

| feature | quem | flags | depende |
|---|---|---|---|
| `planejar-rota` | maria, joao | — | `pesquisar-localizacao` |
```

- `depende` é feature → feature
- relação entre integração e feature não entra em `depende`: vai em `## features relacionadas` do card de integração
- toda feature do arquivo tem linha no mapa

## Marcadores inline

Em linha própria: `TODO:`, `REVIEW:`, `FIXME:`.

## Blocos de código

Blocos cercados são ignorados na validação: servem de exemplo e não definem identificadores.
