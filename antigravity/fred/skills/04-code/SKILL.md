---
name: 04-code
description: Use quando as fases 01-gather, 02-architect e 03-prototype estiverem concluídas e for hora de gerar, testar e entregar o software em `04-code/` usando um time Scrum de agentes LLM em paralelo, com documento de infraestrutura e stack (`infrastructure.md`, aprovado no Sprint 0), submodules git, tradução/execução dos casos Gherkin na linguagem alvo e pipeline GitHub Actions para alpha (a cada push), beta, produção e testes A/B.
whenToUse: O protótipo em 03-prototype/ foi validado e aprovado; o Tech Lead vai propor opções de infraestrutura/stack em 04-code/infrastructure.md (Sprint 0) para aprovação explícita e, em seguida, o time Scrum autônomo vai estruturar submodules por subprojeto, implementar os módulos de 02-architect/ em paralelo, rodar testes e publicar alpha/beta/prod com suporte a testes A/B.
---

# 04-code

> geração automatizada, verificada e rastreável em `04-code/`, conduzida por um **time Scrum de agentes LLM em paralelo**, com blueprint de infraestrutura/stack (`infrastructure.md`) aprovado no Sprint 0, submodules por subprojeto e pipeline `alpha` / `beta` / `prod` + A/B.

## Invariante

`04-code/` transforma `01-gather/` + `02-architect/` + `03-prototype/` em código executável, testado e pronto para deploy contínuo:

- **Fases anteriores são somente leitura.** `01-gather/`, `02-architect/` e `03-prototype/` nunca são alterados nesta fase.
- **Revisão contínua de infraestrutura (`revisao-infra`) → Sprints autônomas (`autonomo`).** Ao entrar na fase 04 **e sempre que a complexidade crescer** (novos NFRs em `01-gather/04-rules/`, novos módulos em `02-architect/` ou alterações em `04-code/infrastructure.md`/`subprojetos.json`), o motor entra automaticamente em modo `revisao-infra`: o Tech Lead reavalia se a infra atual ainda comporta o novo escopo, apresenta **2 a 3 opções comparadas** quando convém evoluir (prós, contras e custo estimado) e atualiza `04-code/infrastructure.md` + `04-code/subprojetos.json`. `code_sprint` fica **bloqueado** até a pessoa aprovar com **`/aprovar-infra`** (`code_infra {acao:"aprovar"}`, que grava o hash da infra e do escopo). Aprovado, o Time Scrum paralelo executa Sprints 1..N em modo **`autonomo`** sem micro-aprovações.
- **Documento de infraestrutura e versão única com `git tag` (exclusiva da fase 04).** `04-code/infrastructure.md` registra opções avaliadas frente aos NFRs, linguagens por subprojeto, banco, **migrations de banco (exclusivas da fase 04)**, hospedagem/CI/CD, A/B e submodules (`04-code/subprojetos.json`). **`04-code/VERSION`** é a fonte única SemVer para todos os projetos/packages (`/versao`); **cada versão gera sua `git tag` anotada `v<VERSION>` exclusivamente na fase 04** via `workflows/release-tag.yml` (nunca nas fases 01–03).
- **Git independente na fase 04 com PR obrigatório.** Diferente das fases 01–03, o time Scrum da fase 04 pode criar quantos worktrees/branches forem necessários e executar `git add`, `git commit`, `git push` e tags de release livremente quando precisar. Toda mudança deve ser registrada via **PR criado e aplicado/mergeado** (o merge do PR entra no histórico do GitHub). As ferramentas `code_*` continuam sem executar Git internamente; quem opera o Git é o time/agente.
- **Tudo de `02-architect/` e `03-prototype/` é coberto.** Cada módulo semântico, `process`, `statement`, `query`, `event`, `entity`, `type`, `role`, `ui`, `widget`, `config` e os contratos tipados (`types/*.ts`, `schema/*.ts`, `queries/*.ts`, `statements/*.ts`) + cenários Gherkin de `03-prototype/` são implementados ou explicitamente justificados; os testes Gherkin de `03-prototype/` são traduzidos/executados na linguagem alvo sem afrouxar critérios.
- **Canais de release via GitHub Actions.**
  - `alpha`: deploy automático a cada push após testes e portões verdes (ambiente interno da LLM);
  - `beta`: promoção controlada para usuários finais beta;
  - `prod`: promoção imutável do artefato validado em `beta`, com rollback;
  - **A/B testing**: variantes configuráveis por feature flags (`02-architect/*/config/`) e/ou roteamento de tráfego com medição de eventos.

## Papéis do Time Scrum de Agentes LLM

1. **Product Owner (PO)**: deriva e prioriza backlog a partir de `01-gather/` (ordem ordinal), `02-architect/` e `03-prototype/`; valida critérios de aceite e aprova histórias.
2. **Scrum Master / Gerente (Orquestrador)**: planeja sprints/ondas paralelas sem conflito de arquivos, monitora bloqueios, coordena integração e controla o estado operacional em `tmp/04-code/scrum/` (sem poluir o Git).
3. **Tech Lead / Arquiteto**: conduz o Sprint 0 comparando opções técnicas contra os NFRs de `01-gather/04-rules/`, mantém `04-code/infrastructure.md` e ADRs, garante aderência aos módulos semânticos de `02-architect/` (statement escreve, query só lê, eventos com produtor/consumidor) e define fronteiras dos submodules.
4. **Times de Desenvolvimento (paralelos por subprojeto/módulo)**: implementam backend, frontend/mobile, dados/migrations, integrações e workflows CI/CD em arquivos/submodules disjuntos.
5. **QA / Testes**: traduz e automatiza os casos Gherkin (`.feature`) e regras de `01-gather/`/`03-prototype/` na linguagem alvo de cada subprojeto; roda `code_verificar`.
6. **Segurança / Revisão**: revisa diffs por onda, verifica segredos, permissões por papel (`roles/`), dependências e riscos antes da integração.

*Papéis podem ser combinados quando o ambiente limitar concorrência, mas todas as responsabilidades permanecem explícitas na Definition of Done.*

## Definition of Done (DoD) por Onda/Sprint

1. `04-code/infrastructure.md` e `04-code/subprojetos.json` atualizados e aprovados (`/aprovar-infra`).
2. Código rastreável a `02-architect/` (`@arch <id>`) e `01-gather/` (`@gather <id>`).
3. Testes automatizados (incluindo regras e permissões de `03-prototype/`) passando via `code_verificar`.
4. `code_validate` sem erros bloqueantes e `code_validate {portao:true}` verde.
5. Integração da onda revisada por Segurança/Revisão sem mascarar falha de nenhuma tarefa paralela.
6. Apenas estado consolidado nos arquivos: sem histórico, changelog ou comentários "antes/agora" (histórico pertence só ao Git) e sem índices/contadores versionados (estado Scrum fica em `tmp/04-code/scrum/`; use `/status`, `/pendentes`, `/rastreabilidade` para economizar tokens).

## Comandos

| Comando | Ferramenta | Quando |
|---|---|---|
| `/status` | `code_status` | resumo de modo (`sprint-0`/`autonomo`), infra, subprojetos, backlog, sprint, cobertura 02/03 e erros/avisos |
| `/pendentes` | `code_pendentes` | lista o que de 02/03 ainda falta implementar em 1 chamada (economiza tokens, sem índice versionado) |
| `/listar` | `code_list` | lista arquivos e artefatos de `04-code/` |
| `/buscar` | `code_find` | busca identificador ou texto em `04-code/` |
| `/abrir` | `code_get` | lê arquivo de `04-code/` |
| `/origem` | `code_origin` | lê artefato de `01-gather/`, `02-architect/` ou `03-prototype/` |
| `/validar` | `code_validate` | valida arquitetura técnica, vínculos 02/03/01, CQRS/EDA, clones e cobertura |
| `/portao` | `code_validate {portao:true}` | compara cobertura contra `tmp/04-code/baseline.json` |
| `/grafo` | `code_graph` | grafo derivado `04-code → 03-prototype → 02-architect → 01-gather` |
| `/rastreabilidade` | `code_rastreabilidade` | matriz derivada de cobertura por módulo e artefato |
| `/referencias` | `code_references` | lista arquivos de `04-code/` que citam um identificador |
| `/refs` | `code_refs` | lista referências de saída de um arquivo de `04-code/` |
| `/marcas` | `code_marca` | lista marcas inline `!!`, `@@` e `##` |
| `/concluir-marca` | `code_marca {acao:"concluir"}` | remove marcador e comentário preservando o texto anterior |
| `/todo` | `code_todo` | lista `04-code/TODO.md` |
| `/limpar-todo` | `code_todo {acao:"limpar"}` | remove duplicatas e referências mortas |
| `/diff` | `code_diff` | confere alterações por git (somente leitura) |
| `/revisar` | `code_review {acao:"diagnostico"}` | diagnóstico paginado com cursor |
| `/revisar-arquivo` | `code_review {acao:"arquivo"}` | lê faixa de linhas |
| `/revisar-diff` | `code_review {acao:"diff"}` | revisa só arquivos alterados |
| `/registrar` | `code_review {acao:"registrar"}` | registra achado normalizado no `TODO.md` |
| `/revisar-tudo` | `code_revisao {acao:"iniciar"}` | inicia journal por hash em `tmp/04-code/revisao.json` |
| `/diff-revisao` | `code_revisao {acao:"diff"}` | lista apenas arquivos alterados |
| `/concluir-revisao` | `code_revisao {acao:"concluir"}` | conclui journal e lista diff real |
| `/semear` | `code_scaffold` | cria `VERSION`, `infrastructure.md`, `subprojetos.json`, `README.md`, `AGENTS.md`, `experimentos.md` e workflows `alpha`/`beta`/`prod` (estado Scrum fica em `tmp/04-code/scrum/`, sem índices/contadores no Git) |
| `/infra` | `code_infra` | verifica status do Sprint 0 (`infrastructure.md` + `subprojetos.json`, pendências e aprovação) |
| `/aprovar-infra` | `code_infra {acao:"aprovar"}` | aprova `infrastructure.md` + `subprojetos.json` por hash e libera o Time Scrum autônomo |
| `/versao` | `code_versao` | gerencia versão única SemVer (`04-code/VERSION`) e sincroniza todos os projetos/packages (`package.json`, `Cargo.toml`, `pyproject.toml`, `build.gradle(.kts)`, `pubspec.yaml`, `subprojetos.json`) |
| `/subprojetos` | `code_subprojetos` | registra subprojetos/submodules git (linguagem, repo, build/test) |
| `/backlog` | `code_backlog` | deriva backlog completo a partir de 02/03/01 |
| `/sprint` | `code_sprint` | cria/atualiza sprint e agrupa tarefas independentes em ondas paralelas (requer `/aprovar-infra`) |
| `/tarefa` | `code_tarefa` | cria/atualiza tarefa com papel, arquivos exclusivos, dependências e DoD |
| `/escrever` | `code_write` | grava arquivo em `04-code/` com diff e validação |
| `/escrever-lote` | `code_write_lote` | grava lote e valida uma vez |
| `/patch` | `code_patch` | edita trecho exato em `04-code/` |
| `/verificar` | `code_verificar` | executa build e testes declarados em `04-code/` com saída controlada |
| `/meta` | `code_meta` | mostra prioridade derivada e normaliza blocos manuais |
| `/ajuda` | `code_ajuda` | imprime regras e catálogo de comandos |
| `/gravar-agents` | `code_ajuda {gravar:true}` | gera `04-code/AGENTS.md` curto |

## Como executar fora do DSH

Via MCP stdio:

```json
{
  "mcpServers": {
    "04-code": {
      "command": "node",
      "args": ["<repo>/skills-and-tools/04-code/bin/mcp.js", "--root", "<projeto>"]
    }
  }
}
```

Via CLI JSON:

```bash
node bin/code.js tools
node bin/code.js code_status --root <projeto>
node bin/code.js code_validate --json '{"portao":true}' --root <projeto>
```

## Nota de Git das ferramentas

As ferramentas `code_*` nunca executam `git add`, `git commit`, `git push` nem `git tag` internamente — elas geram arquivos, manifestos de submodules, scripts e workflows GitHub Actions (`alpha`, `beta`, `prod`, A/B) de forma atômica e auditável. O time/agente da fase 04, porém, pode operar Git de modo independente (worktrees, branches, add, commit, push, tags), sempre criando o PR e aplicando/mergeando o PR para que cada mudança fique registrada no histórico do GitHub.

## Rotas de leitura

| Precisa de | Leia |
|---|---|
| protocolo do time Scrum paralelo | `references/scrum.md` |
| infraestrutura, stack, Sprint 0 e submodules | `references/infrastructure.md` |
| canais alpha, beta, prod e A/B | `references/releases-ab.md` |
| validação, cobertura e rastreabilidade | `references/qualidade.md` |
