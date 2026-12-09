# 02-architect

> fase 02-architect: módulos e artefatos conceituais da solução em `02-architect/`, com índice no README, tipos, validação, marcas de revisão e revisão em lote.

Fase 02-architect: preset de sessão que lê o levantamento em `01-gather/` e mantém, em `02-architect/`, os módulos e os artefatos conceituais da solução — ainda sem implementação.

## O que oferece

- **preset `02-architect`** no seletor de nova sessão, com persona de arquiteto de solução e as ferramentas `req_*` do plugin 01-gather
- **skill** `02-architect` registrado pelo próprio bundle, visível só nesta sessão
- **índice versionado `02-architect/README.md`**: título, resumo `>` e todos os módulos com dependências internas e externas (API ou SDK)
- **ferramentas `arch_*`**: ler, procurar, validar, criar e corrigir artefatos sem despejar arquivos no contexto
- **validação de gramática, tipos e referências**: campos, seções, tabelas, identificadores, id tipado, referências, índices e ciclos entre módulos
- **cobertura do levantamento**: features de `01-gather/` que nenhum artefato cita
- **marcas de revisão**: linhas `!!`, `@@` ou `##` (sem espaço) são marcas de revisão que a sessão executa e remove
- **prioridade herdada**: todo artefato e o `TODO.md` têm o bloco `Importância`/`Prioridade`; o valor é o maior entre as features citadas em `**features.**` (maior importância e maior prioridade, separadas). `README.md` e `AGENTS.md` não têm o bloco
- **referências ao final**: cada artefato termina com `## referências`, listando identificadores e o porquê
- **revisão em lote**: "revisar tudo" marca cada arquivo com uma linha em branco, para revisar um a um pelo `git status`; "concluir revisão" descarta as marcas sem alteração real e lista o que mudou
- **revisão geral `arch_review`**: diagnóstico, leitura em lotes e registro de achados no `TODO.md`

## Estrutura gerada

```
02-architect/
  README.md   AGENTS.md  TODO.md
  <módulo>/
    processes/   statements/  events/
    queries/     entities/    types/
    roles/       ui/          config/     widgets/
```

Um artefato por arquivo, `<id>.md`, com título, resumo `>` e campos/seções. A gramática completa está em `skills/02-architect/references/gramatica.md`.

## Os conceitos

| Pasta | Conceito | Responde |
|---|---|---|
| `processes` | processo | que trabalho corre, com que variáveis, passos e progresso |
| `statements` | comando | que mudança acontece e por qual porta de escrita |
| `events` | evento | que fato aconteceu e quem reage |
| `queries` | consulta | que leitura existe, sempre sem escrita |
| `entities` | entidade | que tabela, campos tipados, índices e referências |
| `types` | tipo | que medida, enumeração ou composição o domínio exige |
| `roles` | papel | quem pode iniciar, executar, consultar, ver, editar |
| `ui` | superfície | o que a pessoa vê, faz e edita |
| `config` | parâmetro | o que muda sem código |
| `widgets` | widget | que dado exige componente visual próprio |

## Dados com tipo

Nenhum campo é número, texto ou data solto.

- `posto` define `PostoId`; o campo é `id-do-posto`, do tipo `PostoId`
- referência a posto é `ref-para-posto`, do tipo `PostoId`
- atributo local carrega a entidade: `nome-do-posto`, `preco-da-gasolina-no-posto`
- preço é `moeda`; distância é `distancia`; tempo é `duracao`
- consumo tem tipo próprio: `consumo-de-eletricidade`, `consumo-gasolina`, `consumo-flex`
- enumeração é um tipo do módulo com `id`, `descrição` e `ícone sugerido` por opção
- todo campo de tabela tem validação

## Ferramentas

| Leitura | Escrita |
|---|---|
| `arch_status`, `arch_find`, `arch_get`, `arch_list` | `arch_write`, `arch_write_lote`, `arch_patch` |
| `arch_validate`, `arch_graph`, `arch_references` | `arch_modules`, `arch_todo`, `arch_scaffold` |
| `arch_requirements`, `arch_review`, `arch_marca`, `arch_refs` | `arch_revisao`, `arch_meta` |

- toda escrita aceita `dry_run`, devolve diff e anexa a validação
- `arch_write_lote` grava vários artefatos e valida uma vez
- `arch_patch` edita campo, acrescenta em seção ou troca trecho exato, sem reescrever o arquivo
- `arch_marca` lista as marcas `!!`, `@@` e `##` e conclui removendo a linha
- `arch_revisao` inicia, mostra o andamento e conclui a revisão em lote, devolvendo alterados e sem alteração
- `arch_meta` lista, define, normaliza e herda a prioridade dos artefatos a partir das features citadas
- `arch_refs` lista as referências de saída e gera `## referências` ao final dos artefatos
- `arch_modules migrar` move um `MODULES.md` antigo para o índice do `README.md`

## Regras

- só se escreve numa entidade por `statement`; `query` só lê
- processo tem gatilho, instâncias, duração, progresso, variáveis tipadas e passos
- mudar variável de processo não dispara evento, a menos que a variável declare o evento
- identificador é único dentro do tipo, minúsculo, com hífen
- dependência externa é fronteira, não arquitetura
- revisão em lote só mexe em `02-architect/` e termina com `arch_revisao` ação `concluir`
- `01-gather/` não é editado nesta fase
