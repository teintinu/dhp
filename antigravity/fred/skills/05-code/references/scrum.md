# Time Scrum de Agentes LLM em Paralelo (05-code)

> protocolo de execução autônoma por ondas paralelas com papéis explícitos, ownership de arquivos e Definition of Done.

## Papéis

- **Product Owner (`po`)**: deriva backlog de `01-gather/` + `02-architect/` + `03-prototype/`, prioriza pela ordem ordinal de `01-gather/` e aceita histórias.
- **Scrum Master / Gerente (`sm`)**: divide o backlog em sprints e ondas paralelas sem sobreposição de arquivos, detecta bloqueios e conduz a integração de cada onda.
- **Tech Lead / Arquiteto (`tech-lead`)**: conduz o **revisão contínua em 04-infrastructure** apresentando 2–3 propostas comparadas de stack/infra baseadas nos NFRs de `01-gather/04-rules/`, mantém `04-infrastructure/infrastructure.md` e `04-infrastructure/subprojetos.json` e garante aderência aos módulos semânticos e CQRS/EDA.
- **Desenvolvimento (`dev-backend`, `dev-frontend`, `dev-mobile`, `dev-dados`, `dev-infra`)**: times paralelos trabalhando em submodules/módulos disjuntos.
- **QA (`qa`)**: traduz os cenários Gherkin (`.feature`) e casos de `03-prototype/` para a linguagem alvo de cada subprojeto e executa `code_verificar`.
- **Segurança / Revisão (`sec-review`)**: revisa permissões (`roles/`), segredos, dependências e integrações antes de fechar a onda.

## Ciclo por Sprint / Onda

0. **revisão contínua em 04-infrastructure (único ponto interativo)**: Tech Lead propõe 2–3 opções de stack/infra, ajusta `04-infrastructure/infrastructure.md` e `04-infrastructure/subprojetos.json` com a pessoa e aguarda **`/aprovar-infra`** (`code_infra {acao:"aprovar"}`). `code_sprint` fica bloqueado até essa aprovação.
1. **Derivar backlog**: `/backlog` (`code_backlog {acao:"derivar"}`) cria/sincroniza `tmp/05-code/scrum/backlog.json` a partir de `02-architect/` + `03-prototype/` (sem índices/contadores no Git).
2. **Planejar sprint e ondas paralelas**: `/sprint` (`code_sprint {acao:"planejar"}`) agrupa tarefas sem conflito de `arquivos` nem dependências abertas na mesma onda paralela.
3. **Disparar agentes em paralelo**: no Antigravity (`invoke_subagent`) ou DSH (subagentes paralelos), cada agente recebe sua tarefa com lista fechada de arquivos/submodule. Sem paralelismo nativo, executa em lotes sequenciais e registra a limitação no log da sprint.
4. **Integrar onda**: nenhuma falha de tarefa pode ser mascarada; roda `code_verificar`, `code_validate {portao:true}` e revisão `sec-review`.
5. **Publicar `alpha`**: com a onda verde, o pipeline de CI/CD publica `alpha` automaticamente a cada push.

## Git e PR na fase 05

O time da fase 05 opera Git de modo independente: pode criar worktrees/branches, fazer `git add`, `git commit`, `git push` e tags de release conforme necessário. Toda entrega deve virar um **PR criado e aplicado/mergeado** para registrar a mudança no histórico do GitHub. Use `/pr` (`code_pr`) para registrar a branch/PR em `tmp/05-code/prs.json` e obter os comandos `gh` de criar, verificar e aplicar/mergear o PR (as ferramentas não executam Git).
