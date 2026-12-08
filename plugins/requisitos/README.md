# Levantamento de requisitos

Preset de sessão para manter um repositório de requisitos com gramática validável.

## O que oferece

- **preset `levantamento`** no seletor de nova sessão, com persona de engenheiro de requisitos
- **skill** `levantamento-de-requisitos` registrado pelo próprio bundle, visível só nesta sessão
- **índice em memória**: nenhum arquivo derivado é gravado; o commit contém apenas a mudança de requisito
- **ferramentas `req_*`**: ler, procurar, validar, criar e renomear sem despejar arquivos no contexto

## Ferramentas

| Leitura | Escrita |
|---|---|
| `req_status`, `req_find`, `req_get`, `req_references` | `req_feature_create`, `req_feature_update` |
| `req_validate`, `req_graph` | `req_scenario_create`, `req_case_create`, `req_case_link` |
| `req_diff`, `req_compare` | `req_question_add`, `req_question_resolve` |
| `req_find_duplicates`, `req_suggest_name` | `req_rename`, `req_absorb_plan` |

## Regras

- o repositório descreve problema, não solução
- identificador da feature é canônico
- nada de commit, push ou arquivo de índice
- toda escrita é atômica e devolve só o resumo do que mudou
