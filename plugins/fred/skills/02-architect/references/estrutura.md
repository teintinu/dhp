# Estrutura e nomes

## Layout

```
02-architect/
  README.md             índice versionado: módulos (ordem das linhas = ordem das pastas), dependências e dependências externas
  AGENTS.md             regras de quem escreve aqui
  TODO.md               revisar e feito
  <NN>-<módulo>/
    01-processes/<NN>-<id>.md
    02-ui/<NN>-<id>.md
    03-statements/<NN>-<id>.md
    04-queries/<NN>-<id>.md
    05-events/<NN>-<id>.md
    06-entities/<NN>-<id>.md
    07-types/<NN>-<id>.md
    08-roles/<NN>-<id>.md
    09-widgets/<NN>-<id>.md
    10-config/<NN>-<id>.md
```

Um módulo existe pela linha no `README.md`. A pasta nasce no primeiro artefato (ou via `arch_modules definir`). Pasta sem linha é erro de validação; linha sem pasta é aviso.

- **Prefixos numéricos nos 3 níveis são apenas ordem de leitura** e **não fazem parte do identificador** (nunca entram em `# \`<id>\``, `**módulo.**`, `README.md` ou referências em crase).
- **Módulos (`<NN>-<módulo>/`)**: seguem a ordem sequencial contínua (`01-`, `02-`, `03-`...) das linhas na tabela `## Módulos` do `README.md` — coloque os módulos mais importantes do negócio no topo e módulos de plugin/extensão ou configuração no final. Em empates ou ao incluir módulos faltantes, preserva-se primeiro a ordem existente e usa-se a prioridade herdada de `01-gather/` apenas para o que faltar.
- **Tipos (`01-processes/` .. `10-config/`)**: ordem fixa de leitura narrativa do comportamento/fluxo até a configuração por último.
- **Arquivos (`<NN>-<id>.md`)**: numeração sequencial contínua por pasta herdada da prioridade de `01-gather/` (preservando ordem existente em empates).
- Renumere sempre que precisar com `arch_ordenar {acao:"aplicar"}` (ou `/ordenar`): o número é apenas visual e não tem efeito prático.

`README.md` é o único derivado que fica versionado. Os demais arquivos são a fonte; não existe índice de artefatos em disco. O README não tem seção "como ler": só o resumo `>` e o índice.

Todo arquivo começa com `# título` e tem o resumo `> o que este arquivo é` como segunda linha não vazia. A prioridade pertence à fase 01 e é herdada das features citadas em `**features.**`; em 02 não se escreve `Importância`/`Prioridade` no markdown. Quando refletida nos arquivos da fase 02, a ordem aparece apenas nos prefixos numéricos de pastas/arquivos. `arch_meta` mostra a ordem herdada e não editável; nenhum artefato nem o `TODO.md` leva bloco de prioridade.

## `README.md`

```md
# 02-architect

> arquitetura conceitual da solução derivada de `01-gather/`: módulos, dependências, dependências externas e artefatos por módulo.

## Módulos

| módulo | o que é | depende de | depende de fora |
|---|---|---|---|
| `pedidos` | registra e acompanha o que o cliente comprou | `catalogo`, `contas` | `stripe` |

## Dependências externas

| dependência | tipo | o que fornece | quem usa |
|---|---|---|---|
| `stripe` | API | cobrança e estorno | `pedidos` |
```

Regras do índice:

- todo identificador citado aparece entre crases (sem prefixo numérico)
- a ordem das linhas em `## Módulos` define a ordem de leitura (`01-`, `02-`, `03-`...) das pastas `<NN>-<módulo>/`; use `arch_modules {acao:"ordenar", ordem:[...]}` para reordenar (núcleo no início, plugins e configuração no final) e `arch_ordenar {acao:"aplicar"}` para renomear em disco
- `depende de` e `depende de fora` usam `—` quando vazio
- `quem usa` de uma dependência externa precisa bater com `depende de fora` dos módulos
- não existe ciclo entre módulos; o grafo é acíclico
- `tipo` de dependência externa é `API` ou `SDK`

O índice é editado só por `arch_modules`. Não edite à mão.

## Nome do módulo

O nome responde "que pedaço do negócio é este?", não "que camada é esta?".

| Bom | Ruim |
|---|---|
| `pedidos`, `catalogo`, `faturamento`, `parceria` | `core`, `shared`, `utils`, `api`, `backend` |
| `estoque`, `custo`, `notificacoes` | `services`, `handlers`, `components` |

Um módulo deve mudar por um motivo só. Se duas features compartilham entidades e vocabulário, provavelmente são o mesmo módulo. Se uma depende da outra por um identificador, são módulos diferentes com dependência declarada.

## Identificadores

- minúsculo, sem acento, hífen, sem número artificial: `finalizar-pedido`, `mapa-de-assentos`
- nome próprio com número continua nome próprio: `iso-8601`, `plano-pro-2026`
- único dentro do tipo; tipos diferentes podem compartilhar nome (o papel `cliente` e a entidade `cliente`)
- o nome do arquivo segue `[<NN>-]<identificador>.md`: ex. `01-finalizar-pedido.md` (o prefixo numérico não faz parte do identificador)
- não se renomeia identificador em uso; cria outro e aposenta o antigo

## O que mora em cada pasta

| Pasta | Um arquivo é | Não é |
|---|---|---|
| `processes` | um trabalho com começo, progresso e fim | uma tela, um endpoint, uma função |
| `statements` | uma mudança de estado pedida por alguém | um formulário, um controller |
| `events` | um fato consumado | uma intenção, um comando |
| `queries` | uma leitura | um relatório pronto, uma tela |
| `entities` | o que se guarda e como se relaciona | um model de framework, um DTO |
| `types` | uma medida, enumeração ou composição do domínio | um tipo de linguagem, um schema |
| `roles` | quem pode o quê | um usuário, um grupo de permissão técnico |
| `ui` | o que a pessoa vê e faz | layout, pixel, componente de framework |
| `config` | parâmetro que muda comportamento | variável de ambiente, segredo de infraestrutura |
| `widgets` | tipo de componente visual e sua razão | implementação do componente |

## Dados com tipo

Nenhum campo é texto, número ou data solto. O tipo diz como formatar, comparar, converter e validar.

- `pedido` define `PedidoId`; o campo é `id-do-pedido`, do tipo `PedidoId`
- referência a pedido é `ref-para-pedido`, do tipo `PedidoId`
- atributo local carrega a entidade: `codigo-do-pedido`, `valor-total-do-pedido`
- preço é `moeda`; distância é `distancia`; tempo é `duracao`
- regras próprias de medida ou composição viram tipo do módulo: `taxa-de-desconto`, `faixa-de-prazo`
- enumeração é um tipo do módulo com opções, descrição e ícone sugerido

O catálogo de tipos do núcleo e as regras de validação estão em `gramatica.md`.

## Dependência entre módulos

Uma dependência existe quando um módulo precisa de um identificador do outro: um processo que usa um statement, uma ui que lê uma query, uma entidade que referencia outra.

- dependência é sempre declarada no `README.md`, mesmo quando o uso é só por identificador
- dependência não é import: é acoplamento de negócio
- se a dependência for de mão dupla, provavelmente falta separar um módulo
- se a dependência for só de leitura e puder ser resolvida por evento, prefira evento

## Dependência externa

API ou SDK aparece no índice quando o módulo depende de algo que não é dele. Registre o que ela fornece e o que continua sendo responsabilidade do módulo. Não descreva payload, autenticação, retry ou tecnologia de chamada: isso é implementação.

## Marcas de revisão

`!!`, `@@` e `##` são comentários inline: aparecem sempre depois de texto na mesma linha. O texto antes é conteúdo; depois do marcador é comentário. Nunca são reconhecidos no início da linha, mesmo com espaços antes, e `##` inline não é título markdown. `arch_marca` lista; `arch_marca` com `acao: concluir` remove só o marcador e o comentário, preservando o texto anterior; se a linha ficar vazia, ela é removida.

## Estado operacional

Estado em `tmp/02-architect/` (`revisao.json`, `baseline.json`); backups em `tmp/.req-backup/`. Nada em `.req/` ou `02-architect/.req/`. O cálculo do corpus não inclui `tmp/`. O `README.md` de `02-architect/` é o índice de módulos versionado, exceção deliberada ao padrão de sem README; outro README de pasta é erro de índice de pasta.

## Diagramas

Mermaid ou ASCII em cerca de código são permitidos em qualquer artefato/README para clarificar a solução; o conteúdo da cerca é ignorado pelo parser e pela validação e não substitui a estrutura nem introduz tecnologia.
