# 01-gather

> fase 01-gather: levantamento de requisitos em `01-gather/`, com índice em memória, validação por tipo, revisão incremental e contadores.

Fase 01-gather: preset de sessão para manter o levantamento em `01-gather/`, com gramática validável e sem arquivos derivados no commit. A fonte da skill e das ferramentas é [`skills-and-tools/01-gather`](../../skills-and-tools/01-gather); este plugin usa cópias geradas.

## O que oferece

- **preset `01-gather`** no seletor de nova sessão, com persona de engenheiro de requisitos
- **skill** `01-gather` registrado pelo bundle
- **tipos de primeira classe**: `feature`, `criterion`, `rule`, `journey`, `scenario`, `test-case`, `persona`, `entity`, `term`, `integration`
- **pastas por tipo e numeradas**: `01-product/`, `02-features/`, `03-criteria/`, `04-rules/`, `05-domain/` e `06-brand/`; um card por arquivo, com prefixo ordinal
- **índice em memória**: nada derivado é gravado; o commit contém só a mudança de requisito
- **ordem no nome**: o prefixo ordinal (`01-`, `02-`…) é a ordem de leitura; a largura cresce quando a pasta passa de 99 itens; `Importância`/`Prioridade` não se escrevem no conteúdo
- **mapa derivado**: `req_mapa` calcula `feature | quem | flags | cita` dos cards; `fontes` não existe mais
- **revisão incremental**: journal em `tmp/01-gather/revisao.json`, hash por arquivo, `diff` só do que mudou
- **estado operacional** em `tmp/01-gather/` (tmp-revisao, baseline e MAP), com backups em `tmp/.req-backup/`, coberto por `.gitignore`
- **templates e gramática** no skill e em `req_ajuda`, não em README de pasta

## Comandos

Os comandos de uso são explícitos com `/` e mapeiam para as ferramentas `req_*`:

| Comando | Ferramenta |
|---|---|
| `/status`, `/buscar`, `/mapa`, `/ajuda` | `req_status`, `req_find`, `req_mapa`, `req_ajuda` |
| `/revisar`, `/revisar-arquivo`, `/registrar` | `req_review` |
| `/ordenar`, `/renumerar`, `/mover-ordem` | `req_ordenar` |
| `/revisar-tudo`, `/diff-revisao`, `/concluir-revisao` | `req_revisao` |
| `/validar`, `/auditar`, `/portao` | `req_validate`, `req_audit` |
| `/marcas`, `/concluir-marca` | `req_marca` |
| `/criar-feature`, `/criar-integracao`, `/criar-cenario`, `/criar-caso` | criação de cards |
| `/editar-card`, `/editar-prosa`, `/aplicar-correcao` | edição segura |
| `/mover-card`, `/mesclar`, `/aposentar`, `/apagar` | ciclo de vida |
| `/limpar-todo`, `/gravar-mapa`, `/gravar-agents` | higiene e estado |

O catálogo completo fica em `req_ajuda` e no `AGENTS.md` gerado.

## Camadas

| Pasta | Responde |
|---|---|
| `01-product/` | `01-produto.md` (por quê, para quem, o que não é e o que fica fora) e `02-glossary/` (`term`, um por arquivo) |
| `03-criteria/` | o que decide, ordena ou classifica o resultado de uma feature (tipo `criterion`) |
| `04-rules/` | restrição ou política acima de qualquer feature (tipo `rule`) |
| `02-features/` | o que o produto faz; integração em `02-features/<NN>-integrations/` |
| `05-domain/` | quem, onde, jornada, cenário e como se verifica |

`03-criteria/` e `04-rules/` são irmãs de `02-features/`. `05-domain/` guarda `01-personas/`, `02-entities/`, `03-journeys/`, `04-scenarios/` e `05-test-cases/`. `01-product/02-glossary/` guarda termos; `06-brand/` guarda a marca, fora do validador.

## Cards

- **feature**: `história`, `quem usa`, `entra`, `sai`, `bordas`, `usa critério`, `variacao-de`
- **criterion**: `o que decide`, `entradas consideradas`, `resultado`, `desempate`, `perguntas abertas`
- **rule**: `enunciado`, `como verificar`
- **journey**: `objetivo`, `começa onde`, `termina onde`, `cenários`, `o que faria a pessoa desistir`
- **scenario**: `quem`, `onde`, `o que acontece`, `o que se espera`, `deriva de`; features cobertas são citações no corpo
- **test-case**: `cenário:` obrigatório, `feature:`, `dado`, `quando`, `então`
- **persona/entity**: papel ou objeto do mundo; a ordem é o prefixo do arquivo
- **term**: `rótulo`, `definição`, `sinônimos`, `especializa`; id em kebab-case
- **integration**: `descrição`, `url`, `pricing`, `licenciamento` e `camada` (`frontend`, `backend` ou `ambos`); as features atendidas são citações em crase

`camada` é o único campo de decisão de arquitetura admitido num card. Integração é uma só, com variações por camada quando fizer sentido.

## Ferramentas

| Leitura | Escrita |
|---|---|
| `req_status`, `req_find`, `req_get`, `req_references` | `req_feature_create`, `req_feature_update`, `req_feature_update_lote` |
| `req_meta`, `req_marca`, `req_mapa` | `req_meta`, `req_marca`, `req_revisao`, `req_ordenar` |
| `req_validate`, `req_audit`, `req_graph`, `req_ajuda` | `req_integration_create`, `req_scenario_create`, `req_case_create`, `req_case_link` |
| `req_diff`, `req_compare`, `req_todo` | `req_question_add`, `req_question_resolve`, `req_map_row` (exceção) |
| `req_find_duplicates`, `req_suggest_name` | `req_doc_edit`, `req_card_edit`, `req_aplicar`, `req_feature_move` |
| | `req_archive`, `req_delete`, `req_merge`, `req_rename`, `req_absorb_plan` |

## Validação e portão

`/validar` devolve erros e avisos por tipo, cobertura em três camadas e carimbo `commit` + `corpusHash`.

- **erro**: vínculo quebrado, cenário/caso citando card inexistente, caso sem `cenário:`, README de índice, clone provável, critério/termo/regra inválidos, solução/histórico/índice/anexo/numeração e arquivo fora do contrato de `product/`
- **aviso**: cobertura por família em porcentagem (feature sem cenário e/ou sem caso), campos ausentes, peso legado no conteúdo e numeração com lacuna
- **portão**: `/portao` compara com `tmp/01-gather/baseline.json` e falha só se a cobertura piorar

## Revisão

- `/revisar-tudo` grava hash por arquivo em `tmp/01-gather/revisao.json`, sem tocar em documento
- `/diff-revisao` devolve só o que mudou desde a última revisão
- `/concluir-revisao` atualiza o journal e lista alterados por diff real
- `/revisar` em lotes usa cursor estável `arquivo:linha` e sobrevive a edição
- `/revisar` no diagnóstico nunca corta lista no meio: cada corte traz total, cursor e aviso explícito

## Higiene

- `01-gather/AGENTS.md` é gerado por `req_ajuda --gravar`: só regra, no máximo ~20 linhas, sem índice
- não existe `README.md` de pasta nem índice manual; use `req_status`, `req_find`, `req_mapa` ou `req_ajuda`
- `TODO.md` é texto livre e opcional; `req_todo limpar` remove duplicata exata e `arquivo:linha` que deixou de existir
- `req_map_row` só funciona como exceção explícita em `tmp/01-gather/MAP.md`; o mapa normal é `req_mapa`

## Git

A skill não executa `git add`, `git commit` nem `git push` sem pedido explícito.
