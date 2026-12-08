# Levantamento de requisitos

Preset de sessão para manter um repositório de requisitos com gramática validável.

## O que oferece

- **preset `levantamento`** no seletor de nova sessão, com persona de engenheiro de requisitos
- **skill** `levantamento-de-requisitos` registrado pelo próprio bundle, visível só nesta sessão
- **índice em memória**: nenhum arquivo derivado é gravado; o commit contém apenas a mudança de requisito
- **ferramentas `req_*`**: ler, procurar, validar, criar e renomear sem despejar arquivos no contexto
- **revisão geral `req_review`**: diagnóstico mecânico de todas as camadas, leitura em lotes e registro de incoerências no `TODO.md`
- **contadores no canto**: um badge vermelho com as pendências que impedem seguir para o planejamento e um badge neutro com todos os TODOs; clicar abre o primeiro item no painel da direita

## Contadores

| Badge | Conta |
|---|---|
| vermelho | itens do bloco `revisar` do `TODO.md`, perguntas abertas e erros da validação (identificador duplicado, cenário ou caso incompleto, link `.md` quebrado, feature sem linha no mapa) |
| neutro | todos os itens do `TODO.md` mais as linhas `TODO:`, `FIXME:` e `REVIEW:` em `features/`, `domain/` e `product/` |

A varredura acontece no navegador pelo serviço de arquivos da sessão; nada derivado é gravado. Os contadores somem quando zeram e não aparecem sem sessão à vista.

## Revisão geral

Peça **"revisar"**. A ferramenta percorre `product/*`, `features/*` e `domain/*` sem ler arquivo por arquivo:

| Ação | O que faz |
|---|---|
| `diagnostico` | cobertura entre features, cenários e casos; dependências e ciclos; links; perguntas abertas; IDs parecidos; cards duplicados; linguagem de solução; lápides |
| `lote` | devolve cada linha dos documentos em unidades citáveis (`arquivo:linhas`), com `cursor` até o fim |
| `arquivo` | relê um único arquivo, com faixa de linhas |
| `registrar` | anexa os achados ao bloco `revisar` do `TODO.md`, sem duplicar |

O modelo lê o diagnóstico, percorre todos os lotes, corrige o que é claro e transforma o resto em pergunta aberta ou pendência registrada. `detalhe: "completo"` amplia as listas do diagnóstico.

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
