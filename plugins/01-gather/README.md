# 01-gather

> fase 01-gather: levantamento de requisitos em `01-gather/`, com índice em memória, validação, revisão em lotes e contadores.

Fase 01-gather: preset de sessão para manter o levantamento de requisitos em `01-gather/`, com gramática validável.

## O que oferece

- **preset `01-gather`** no seletor de nova sessão, com persona de engenheiro de requisitos
- **skill** `01-gather` registrado pelo próprio bundle, visível só nesta sessão
- **índice em memória**: nenhum arquivo derivado é gravado; o commit contém apenas a mudança de requisito
- **ferramentas `req_*`**: ler, procurar, validar, criar e renomear sem despejar arquivos no contexto
- **revisão geral `req_review`**: diagnóstico mecânico de todas as camadas, leitura em lotes e registro de incoerências no `01-gather/TODO.md`
- **marca em `bands/`**: logomarca, `paleta.md` e regras de uso ficam fora do mapa e do validador
- **integração como feature**: `req_integration_create` cria o card `integracao-*` com descrição, url, pricing, licenciamento e features relacionadas; se houver SDK, registra as linguagens. Não existe catálogo de provedores
- **postura de descoberta**: perguntas e recomendações contextualizadas são bem-vindas; o que não for confirmado vira pergunta aberta
- **prioridade em cada identificador**: cada bloco com identificador tem descrição e `Importância`/`Prioridade` próprias; arquivo não tem prioridade própria; o produto dos dois ordena o trabalho
- **marcas de revisão**: linhas `!!`, `@@` ou `##` (sem espaço) são marcas de revisão que a sessão executa e remove com `req_marca`
- **revisão de identificadores**: "revisar identificadores" (ou "revisar prioridades") gera `01-gather/tmp-revisao.txt` com problemas e recomendações no topo e todos os identificadores em importância, prioridade, tipo e descrição, problemas primeiro; "aplicar" grava e apaga o arquivo
- **revisão em lote**: "revisar tudo" marca cada arquivo com uma linha em branco, para revisar um a um pelo `git status`; "concluir revisão" descarta as marcas sem alteração real e lista o que mudou
- **contadores no canto**: um badge vermelho com as pendências que impedem seguir para o planejamento e um badge neutro com todos os TODOs; clicar abre o primeiro item no painel da direita

## Contadores

| Badge | Conta |
|---|---|
| vermelho | itens do bloco `revisar` do `01-gather/TODO.md`, perguntas abertas e erros da validação (identificador duplicado, cenário ou caso incompleto, link `.md` quebrado, feature sem linha no mapa, integração sem descrição, url, pricing, licenciamento ou features relacionadas, SDK sem linguagens) |
| neutro | todos os itens do `01-gather/TODO.md` mais as linhas `TODO:`, `FIXME:` e `REVIEW:` em `01-gather/features/`, `01-gather/domain/` e `01-gather/product/` |

A varredura acontece no navegador pelo serviço de arquivos da sessão; nada derivado é gravado. Os contadores somem quando zeram e não aparecem sem sessão à vista.

## Revisão geral

Peça **"revisar"**. A ferramenta percorre `01-gather/product/*`, `01-gather/features/*` e `01-gather/domain/*` sem ler arquivo por arquivo:

| Ação | O que faz |
|---|---|
| `diagnostico` | cobertura entre features, cenários e casos; dependências e ciclos; links; perguntas abertas; IDs parecidos; cards duplicados; linguagem de solução; lápides |
| `lote` | devolve cada linha dos documentos em unidades citáveis (`arquivo:linhas`), com `cursor` até o fim |
| `arquivo` | relê um único arquivo, com faixa de linhas |
| `registrar` | anexa os achados ao bloco `revisar` do `01-gather/TODO.md`, sem duplicar |

O modelo lê o diagnóstico, percorre todos os lotes, corrige o que é claro e transforma o resto em pergunta aberta ou pendência registrada. `detalhe: "completo"` amplia as listas do diagnóstico.

## Integrações

Integração com provedor é feature, não camada. O card fica em `01-gather/features/integracoes/`, usa identificador `integracao-<provedor>` e responde:

- `descrição` — o que a integração entrega e o que não entrega
- `url` — documentação, página de preço e termos
- `pricing` — custo por unidade, agrupado por feature relacionada quando fizer sentido
- `licenciamento` — o que os termos permitem guardar, cachear, redistribuir e atribuir
- `features relacionadas` — quais features a integração consegue atender
- `sdk` — quando houver SDK, as linguagens suportadas

`req_integration_create` cria o card completo e a linha no mapa. `req_graph` devolve `oferece` e `oferecidaPor` para navegar entre integração e features. Preço é referência; a fonte oficial manda.

## Ferramentas

| Leitura | Escrita |
|---|---|
| `req_status`, `req_find`, `req_get`, `req_references` | `req_feature_create`, `req_feature_update` |
| `req_meta`, `req_marca` | `req_meta`, `req_marca`, `req_revisao`, `req_identificadores` |
| `req_validate`, `req_graph` | `req_integration_create` |
| `req_diff`, `req_compare` | `req_scenario_create`, `req_case_create`, `req_case_link` |
| `req_find_duplicates`, `req_suggest_name` | `req_question_add`, `req_question_resolve` |
| | `req_map_row`, `req_doc_edit`, `req_card_edit`, `req_feature_move` |
| | `req_archive`, `req_delete`, `req_merge`, `req_rename`, `req_absorb_plan` |

## Correção segura

As ferramentas de escrita aceitam `dry_run: true`, devolvem o diff de linhas e, depois de gravar, anexam erros e avisos da validação. Toda escrita é atômica (tmp + rename) e só o trecho pedido muda.

| Ferramenta | O que faz |
|---|---|
| `req_feature_update` | atualiza um campo e **cria a seção quando falta**, na ordem canônica do card; aceita `**campo.**` e `## campo`/`### campo` |
| `req_feature_update_lote` | aplica vários `{id, campo, valor}` em ordem, com resultado por item e um único diff/validação por arquivo |
| `req_map_row` | `set`, `add`, `remove` e `move` na tabela `## Mapa da família`; recusa dependência com curinga ou que feche ciclo e avisa quando a linha não tem card |
| `req_doc_edit` | `replace`, `append` e `delete` de prosa fora de card, por âncora de seção; exige trecho único e mostra as linhas das ocorrências |
| `req_card_edit` | edita um bloco dentro do card por id + trecho exato ou id + intervalo de linhas: `replace`, `delete` e `append` ao fim de uma seção, sem atravessar a fronteira do card |
| `req_feature_move` | move o card entre arquivos da mesma família, inclusive para o arquivo próprio da feature, levando a linha do mapa e ajustando links |
| `req_case_link` | liga casos a cenário/feature e cenários a features em lote, devolvendo por item `ligado`, `ignorado` com motivo ou `erro` |
| `req_archive` | aposenta uma feature com o marcador `**aposentada.**`, mantém o histórico e remove a linha do mapa |
| `req_delete` | remove um documento com `confirmar: true`, backup em `.req-backup/` e recusa se cenário, caso ou integração o referenciar |
| `req_merge` | mescla dois identificadores do mesmo tipo: une o conteúdo, troca referências, consolida o mapa e remove o card/arquivo absorvido |

## Regras

- todo arquivo tem resumo `>` e o bloco de revisão `Importância`/`Prioridade` (padrão 1); `req_meta` normaliza
- marca `!!`, `@@` ou `##` é pedido, não texto: cumpra e conclua com `req_marca`
- revisão de identificadores é exclusiva do 01-gather e termina com `req_identificadores` ação `aplicar`
- revisão em lote só mexe em `01-gather/` e termina com `req_revisao` ação `concluir`
- o repositório descreve problema, não solução; integração com provedor é feature `integracao-*`
- identificador da feature é canônico
- nada de commit, push ou arquivo de índice
- toda escrita é atômica e devolve só o resumo do que mudou
