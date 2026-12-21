# 02-architect

> fase 02-architect: módulos e artefatos conceituais da solução em `02-architect/`, com índice no README, tipos, validação em três camadas, comandos `/...`, marcas inline e revisão incremental.

Fase 02-architect: preset de sessão que lê o levantamento em `01-gather/` e mantém, em `02-architect/`, os módulos e os artefatos conceituais da solução — ainda sem implementação. Usa a skill portátil `skills-and-tools/02-architect`; o plugin só contém cópias geradas (index, engine e skill). A fonte única é `skills-and-tools/02-architect`; não edite as cópias.

## Comandos

Todo comando de uso é explícito com `/`; o catálogo sai de `arch_ajuda` e aparece em `SKILL.md`, no preset e no `AGENTS.md` gerado.

- **Leitura:** `/status`, `/buscar`, `/abrir`, `/listar`, `/validar`, `/portao`, `/grafo`, `/referencias`, `/requisitos`, `/marcas`, `/concluir-marca`, `/todo`, `/diff`
- **Revisão:** `/revisar`, `/revisar-arquivo`, `/registrar`, `/revisar-tudo`, `/diff-revisao`, `/concluir-revisao`, `/revisar-diff`
- **Escrita:** `/semear`, `/modulos`, `/escrever`, `/escrever-lote`, `/patch`, `/refs`, `/meta`, `/limpar-todo`, `/gravar-agents`, `/ajuda`

## O que oferece

- **preset `02-architect`** no seletor de nova sessão, com persona de arquiteto de solução e as ferramentas `req_*` do plugin 01-gather
- **skill portátil** `02-architect` registrado pelo bundle com `source` e `content` em string
- **índice versionado `02-architect/README.md`**: título, resumo `>` e todos os módulos com dependências internas e externas (API ou SDK); é a única exceção ao padrão de sem README de pasta
- **ferramentas `arch_*`**: ler, procurar, validar, criar e corrigir artefatos sem despejar arquivos no contexto
- **validação em três camadas**: erro de vínculo quebrado agregado por causa raiz, aviso de cobertura agrupado por família em porcentagem e portão contra `tmp/02-architect/baseline.json`
- **cobertura do levantamento**: features de `01-gather/` sem arquitetura, por família; detecção de clone/duplicata citando arquivo:linha e irmão; filtros de linguagem de solução com allowlist `@@`
- **marcas inline**: `!!`, `@@` e `##` só depois de texto na mesma linha; `/concluir-marca` remove só marcador e comentário, preservando o texto
- **peso derivado**: derivado das features citadas em `**features.**` (maior importância e maior prioridade); não editável e nunca escrito no artefato nem no `TODO.md`
- **referências ao final**: cada artefato termina com `## referências`, listando identificadores e o porquê
- **revisão incremental**: `/revisar-tudo` grava hash por arquivo em `tmp/02-architect/revisao.json` sem tocar documentos; `/diff-revisao` mostra só o que mudou; `/revisar` usa cursor estável `arquivo:linha`; `/concluir-revisao` atualiza o journal
- **revisão geral `arch_review`**: diagnóstico paginado com total/exibidos/cursor/aviso, lotes, diff dos alterados e registro normalizado no `TODO.md`
- **TODO livre e opcional**: `/limpar-todo` remove duplicata exata e referência `arquivo:linha` morta; não tem id, estado nem schema

## Estrutura gerada

```
02-architect/
  README.md   AGENTS.md  TODO.md
  <módulo>/
    processes/   statements/  events/
    queries/     entities/    types/
    roles/       ui/          config/     widgets/
```

Um artefato por arquivo, `<id>.md`, com título, resumo `>` e campos/seções. A gramática completa está em `skills-and-tools/02-architect/references/gramatica.md` (cópia em `skills/02-architect/references/`).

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

## Estado e ferramentas

O estado operacional fica em `tmp/02-architect/` (`revisao.json`, `baseline.json`) e backups em `tmp/.req-backup/`; não existe `.req/` nem `02-architect/.req/`. `tmp/.gitignore` cobre `01-gather/`, `02-architect/` e `.req-backup/`.

| Leitura | Revisão | Escrita |
|---|---|---|
| `arch_status`, `arch_find`, `arch_get`, `arch_list` | `arch_review`, `arch_revisao`, `arch_marca` | `arch_scaffold`, `arch_modules`, `arch_write`, `arch_write_lote` |
| `arch_validate`, `arch_graph`, `arch_references` | `arch_diff` | `arch_patch`, `arch_refs`, `arch_meta`, `arch_todo`, `arch_ajuda` |
| `arch_requirements` | | |

- toda escrita aceita `dry_run`, devolve diff de linhas, anexa validação, é atômica e informa quando não fez nada
- `arch_write_lote` grava vários artefatos e valida uma vez; `arch_patch` edita um arquivo por vez
- `arch_marca` lista e conclui as marcas inline preservando o texto anterior
- `arch_meta` mostra o peso derivado e não editável; `normalizar` remove blocos manuais com relatório por arquivo
- `arch_ajuda` imprime gramática e catálogo; `arch_ajuda {gravar:true}` gera `02-architect/AGENTS.md` curto, sem índice
- `arch_refs` lista as referências de saída e gera `## referências` ao final dos artefatos
- `arch_modules migrar` move um `MODULES.md` antigo para o índice do `README.md`

## Regras

- só se escreve numa entidade por `statement`; `query` só lê
- processo tem gatilho, instâncias, duração, progresso, variáveis tipadas e passos
- mudar variável de processo não dispara evento, a menos que a variável declare o evento
- identificador é único dentro do tipo, minúsculo, com hífen
- dependência externa é fronteira, não arquitetura
- `01-gather/` não é editado nesta fase
- o agente nunca executa `git add`, `git commit` nem `git push` sem pedido explícito

## Desenvolvimento

```bash
node skills-and-tools/02-architect/scripts/build.mjs --check
node --test skills-and-tools/02-architect/test/*.test.js
node --test plugins/02-architect/test/*.test.js
```

Fonte única: `skills-and-tools/02-architect`. Gere as cópias com `node skills-and-tools/02-architect/scripts/build.mjs`.
