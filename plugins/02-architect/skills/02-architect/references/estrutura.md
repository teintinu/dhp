# Estrutura e nomes

## Layout

```
02-architect/
  README.md           índice versionado: módulos, dependências e dependências externas
  AGENTS.md           regras de quem escreve aqui
  TODO.md             revisar e feito
  <módulo>/
    processes/<id>.md
    statements/<id>.md
    events/<id>.md
    queries/<id>.md
    entities/<id>.md
    types/<id>.md
    roles/<id>.md
    ui/<id>.md
    config/<id>.md
    widgets/<id>.md
```

Um módulo existe pela linha no `README.md`. A pasta nasce no primeiro artefato. Pasta sem linha é erro de validação; linha sem pasta é aviso.

`README.md` é o único derivado que fica versionado. Os demais arquivos são a fonte; não existe índice de artefatos em disco. O README não tem seção "como ler": só o resumo `>` e o índice.

Todo arquivo começa com `# título` e tem o resumo `> o que este arquivo é` como segunda linha não vazia. O peso não é escrito no arquivo: ele é derivado das features citadas em `**features.**` (maior importância e maior prioridade, aplicadas separadamente; peso = prioridade × importância). `arch_meta` mostra o valor derivado e não editável; nenhum artefato nem o `TODO.md` leva bloco `Importância`/`Prioridade`.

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

- todo identificador citado aparece entre crases
- `depende de` e `depende de fora` usam `—` quando vazio
- `quem usa` de uma dependência externa precisa bater com `depende de fora` dos módulos
- não existe ciclo entre módulos; o grafo é acíclico
- `tipo` de dependência externa é `API` ou `SDK`

O índice é editado só por `arch_modules`. Não edite à mão.

## Nome do módulo

O nome responde "que pedaço do negócio é este?", não "que camada é esta?".

| Bom | Ruim |
|---|---|
| `pedidos`, `abastecimento`, `parceria`, `telemetria` | `core`, `shared`, `utils`, `api`, `backend` |
| `frota`, `custo`, `navegacao` | `services`, `handlers`, `components` |

Um módulo deve mudar por um motivo só. Se duas features compartilham entidades e vocabulário, provavelmente são o mesmo módulo. Se uma depende da outra por um identificador, são módulos diferentes com dependência declarada.

## Identificadores

- minúsculo, sem acento, hífen, sem número artificial: `finalizar-pedido`, `poltronas-aviao`
- nome próprio com número continua nome próprio: `pr-444`, `mg4-urban-54kw`
- único dentro do tipo; tipos diferentes podem compartilhar nome (o papel `motorista` e a entidade `motorista`)
- o nome do arquivo é o identificador: `finalizar-pedido.md`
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

- `posto` define `PostoId`; o campo é `id-do-posto`, do tipo `PostoId`
- referência a posto é `ref-para-posto`, do tipo `PostoId`
- atributo local carrega a entidade: `nome-do-posto`, `preco-da-gasolina-no-posto`
- preço é `moeda`; distância é `distancia`; tempo é `duracao`
- consumo tem tipo próprio do módulo: `consumo-de-eletricidade`, `consumo-gasolina`, `consumo-flex`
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
