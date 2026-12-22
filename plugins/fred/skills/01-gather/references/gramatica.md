# Gramática

O validador confere títulos, campos, vínculos, cobertura e pertinência. Use exatamente estas formas.

## Pertinência

Antes da forma, o conteúdo responde **qual problema existe, para quem e por quê**. `/auditar` recusa seção numerada, versão, fase, índice, anexo, glossário paralelo, mapa manual, preço de produto e arquivo fora do contrato de `product/`. Solução, contrato de API, arquitetura e modelo de dados não entram em nenhum tipo; quando o assunto é provedor, o único campo de decisão é `camada`.

## Topo de arquivo

Todo documento de `product/`, `criteria/`, `rules/`, `features/` e `domain/` começa com título e resumo:

```markdown
# título

> o que este arquivo é, em uma frase
```

`TODO.md` é texto livre e não tem schema. `AGENTS.md` é gerado por `req_ajuda --gravar`. README de pasta é proibido.

## Ordem

A ordem de leitura é o **prefixo numérico do arquivo**, não um campo. A largura começa em dois dígitos e cresce quando a pasta passa de 99 itens:

```markdown
01-conta.md
02-criar-conta.md
03-entrar-sem-conta.md
```

Um card por arquivo: `#` + id em crase, uma descrição `>` e as seções do tipo. Não se escreve `Importância` nem `Prioridade` no conteúdo; `req_meta normalizar` remove o peso legado. Para inserir um arquivo entre dois, use `req_ordenar {acao:"mover", arquivo:"X", entre:["A","B"]}`; a ferramenta renumera os irmãos e reescreve os links.

Os ids de card continuam em português kebab-case. Nomes de tipo e de pasta são em inglês.

## Feature

```markdown
# `planejar-rota`

> frase curta que diz o que a feature resolve

## história
## quem usa
## entra
## sai
## variações
## bordas
## usa critério
## variacao-de
## Perguntas abertas
```

Obrigatórios: `história`, `quem usa`, `entra`, `sai`. `usa critério` cita critério em `criteria/`; `variacao-de` cita a feature base e tira o card da contagem de features. Relações com outras features são citações em crase no texto, não campo-lista.

`fora de escopo` não é seção do card: existe uma vez por família, em `## fora de escopo` no arquivo da família. Repetir em cada card é erro de validação.

## Critério

```markdown
## `mais-barato`

> por que este critério existe

## o que decide

## entradas consideradas

## resultado

## desempate

## Perguntas abertas
```

Critério decide, ordena ou classifica o resultado de uma feature. Não tem `quem usa`, `entra` nem `sai`. Uma feature o cita com `**usa critério.** \`mais-barato\``. Critério sem dono (feature que o usa ou documento de produto que o fixa) gera aviso; citado sem card gera erro; definido em dois arquivos gera erro.

## Regra

```markdown
## `sem-sdk-de-advertising`

> restrição que vale acima de qualquer feature

## enunciado
## como verificar
```

Regra não é feature nem critério. Regra duplicada em duas fontes é erro; documento que a contradiz gera aviso com `arquivo:linha`.

## Jornada

```markdown
## `sair-de-casa-e-chegar-ao-destino`

> objetivo ponta a ponta

## objetivo
## começa onde
## termina onde
## cenários
## o que faria a pessoa desistir
```

Jornada atravessa várias features. Não existe tipo `use case` nem `processo`.

## Cenário

```markdown
## `cliente-conclui-primeiro-pedido`

**quem.** `cliente`
**onde.** ...
**o que acontece.** ...
**o que a pessoa faz.** ...
**o que se espera.** ...
**se der errado.** ...
**deriva de.** `cliente-conclui-primeiro-pedido` | —
```

As features que o cenário cobre saem das citações em crase no corpo, fora de `deriva de`.

Obrigatórios: `quem`, `onde`, `o que acontece`, `o que se espera`, `deriva de`. Em `quem`, o id pode ser persona, entidade, lugar ou evento; só é erro quando não casa com nenhum tipo.

## Caso de teste

Pasta `domain/test-cases/`, tipo `test-case`:

```markdown
## `caso-desvio-por-granada`

cenário: `pr-444-fechada-no-km-21`
feature: `rota-alternativa`

dado que ...
quando ...
então ...
```

Obrigatórios: `dado`, `quando`, `então`, `cenário:`. `feature:` é recomendado. Caso sem cenário é erro.

## Persona e entidade

`domain/personas/` e `domain/entities/` (ou `places/` e `events/`). Sem peso. Pessoa, lugar e veículo citados precisam existir.

## Termo

`01-product/02-glossary/<NN>-<termo>.md`, tipo `term`:

```markdown
# `assinante`

> pessoa com plano recorrente ativo

**rótulo.** Assinante
**definição.** pessoa com plano recorrente ativo no produto.
**sinônimos.** pagante, usuário premium
**especializa.** `cliente`
```

Id minúsculo kebab-case; rótulo livre. Sinônimos listados em `**sinônimos.**` geram aviso de normalização para o termo canônico quando usados no restante do levantamento. Termo citado sem card gera aviso `termo não definido`; id que colide com outro tipo gera erro.

## Integração

`features/integrations/<provedor>.md`, tipo `integration`:

```markdown
# `integracao-google-maps`

> o que a integração entrega e o que não entrega

**camada.** ambos

## descrição
## história
## url
## pricing
## licenciamento
## sdk
## variações
## bordas
## fora de escopo
```

Obrigatórios: `descrição`, `url`, `pricing`, `licenciamento`. `camada` aceita `frontend`, `backend` ou `ambos`; é o único campo de arquitetura. `sdk`, quando existe, declara linguagens. As features atendidas saem das citações em crase no corpo. Duas camadas do mesmo provedor são variações de um card, não dois.

## Relações por citação

Não existe campo `features`, `features relacionadas`, `depende de`, `escopo`, `origem` nem coluna `fontes`. A relação é uma citação em crase no corpo:

- cenário → feature: qualquer feature citada no cenário, fora de `deriva de` e de `Perguntas abertas`
- integração → feature: qualquer feature citada no card da integração
- feature → feature: qualquer feature citada no card; `/grafo` chama a aresta de `cita`
- regra → card: qualquer id citado no enunciado ou em `como verificar`

Citação negativa não conta: em “não atende `y`” ou “sem `y`”, o id não vira aresta. Cite só o que a relação afirma.

O card não é um índice: a mesma citação pode servir à leitura e à ferramenta.

## Mapa derivado

Não escreva `## Mapa da família` em documento. `req_mapa` calcula:

| feature | quem | flags | cita |
|---|---|---|---|
| `planejar-rota` | `maria`, `joao` | — | `pesquisar-localizacao` |

`quem` vem de `quem usa` (ou dos cenários que citam a feature); `flags` de `flags`; `cita` das features citadas no card. O provedor vem do card `integracao-*` que cita a feature; a coluna `fontes` não existe. `req_mapa {gravar:true}` escreve somente `tmp/01-gather/MAP.md`; `req_map_row` é exceção explícita.

## Marcadores

`!!`, `@@` e `##` são marcas **inline**: ficam no fim de uma linha que já tem texto antes. O que vem depois do marcador comenta o que vem antes dele na mesma linha. Marcador no início da linha não é marca. Exemplo: `a rota precisa funcionar offline @@ decidir cache`. `##` com espaço é título; `##` sem espaço depois de texto é marca. `@@` também funciona como allowlist de linguagem de solução.

## Perguntas abertas

```markdown
## Perguntas abertas

- `revisar-duplicacao` — decidir se o card absorve o critério. impacto: médio.
```

Formato: `-` + id em crase + travessão + texto + `impacto:` (`alto`, `médio`, `baixo`).

## Diagramas Mermaid e ASCII

Cercas de código `mermaid` ou ASCII são permitidas em qualquer arquivo para clarificar o problema. O parser, a validação, as marcas inline e as checagens de termos/linguagem ignoram o conteúdo da cerca; títulos, tabelas e tokens dentro dela não criam cards, seções nem referências. O texto fora da cerca continua sendo a fonte do requisito; use linguagem de problema, sem tecnologia.
