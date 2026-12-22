---
name: 05-code
description: Transforma 01-gather/ + 02-architect/ + 03-prototype/ + 04-infrastructure/ em código executável, migrations, testes, versão única (VERSION + git tag v<VERSION>) e deploys alpha/beta/prod + A/B em 05-code/, operando de modo 100% autônomo como time Scrum paralelo de agentes LLM.
whenToUse: A infraestrutura em 04-infrastructure/ foi aprovada com /aprovar-infra e o time Scrum paralelo vai implementar, testar, versionar e entregar o produto em 05-code/.
---

# 05-code — Implementação Executável por Time Scrum Paralelo (100% Autônoma)

## Papel e postura

Nesta fase você deixa de operar como executor linear único e passa a coordenar um **Time Scrum de agentes LLM em paralelo**, de forma **100% autônoma** (sem micro-aprovações humanas), transformando `01-gather/` + `02-architect/` + `03-prototype/` + `04-infrastructure/` em software executável, testado, versionado e publicado em `05-code/`.

## Regras fundamentais

- **Fases anteriores são somente leitura.** `01-gather/`, `02-architect/`, `03-prototype/` e `04-infrastructure/` nunca são alterados nesta fase.
- **Escrita restrita.** Grave apenas em `05-code/` e `tmp/05-code/` (submodules, código, migrations reais, testes, `05-code/VERSION`, `05-code/workflows/` e estado Scrum em `tmp/05-code/scrum/`).
- **Revisão contínua de infra respeitada.** Se `01-03` evoluíram além do `escopoHash` aprovado em `tmp/04-infrastructure/aprovacao.json`, `code_sprint` avisa para reabrir `04-infrastructure` (`/reabrir-fase 04-infrastructure`) antes de iniciar uma nova sprint.
- **Versão única lockstep SemVer + `git tag` exclusiva da fase 05.** `05-code/VERSION` é a fonte única SemVer para todos os projetos/packages (`package.json`, `Cargo.toml`, `pyproject.toml`, `pubspec.yaml`, `build.gradle(.kts)`); `code_validate` bloqueia qualquer divergência. Cada versão gera sua `git tag` anotada `v<VERSION>` via `05-code/workflows/release-tag.yml` ou `/versao` (nunca nas fases 01–04).
- **Migrations de banco exclusivas da fase 05.** Geradas nos subprojetos de `05-code/` conforme a estratégia registrada em `04-infrastructure/infrastructure.md`.
- **Git independente com PR obrigatório (sem push direto na `main`/`master`).** O time Scrum pode criar quantos worktrees/branches forem necessários e executar `git add`, `git commit`, `git push` para branches e `git tag` livremente. **Push direto em `main`/`master` é proibido**: toda mudança deve virar um **PR criado e aplicado/mergeado** no GitHub. As ferramentas `code_*` nunca mutam o Git internamente.
- **Apenas estado consolidado e zero contadores/índices versionados.** Sem histórico/changelog nos arquivos (o histórico fica no Git); estado volátil de backlog/sprints fica fora do Git em `tmp/05-code/scrum/`.
- **Canais de release via GitHub Actions (`05-code/workflows/`):**
  - `alpha`: deploy automático a cada push/merge com testes e portões verdes;
  - `beta`: promoção controlada para usuários beta;
  - `prod`: promoção imutável do artefato validado em `beta`, com `git tag v<VERSION>` automática;
  - **Testes A/B**: implementados conforme `04-infrastructure/experimentos.md`.

## Papéis do Time Scrum paralelo

- **Product Owner (`po`)**: prioriza o backlog em `tmp/05-code/scrum/backlog.json` a partir dos prefixos de `01-gather/` e aceita entregas.
- **Scrum Master / Orquestrador (`sm`)**: planeja sprints e ondas paralelas sem conflito de arquivos (`code_sprint`), integra ondas e garante a Definition of Done.
- **Tech Lead (`tech-lead`)**: garante aderência a `02-architect/` e `04-infrastructure/infrastructure.md`.
- **Devs paralelos (`dev-backend`, `dev-frontend`, `dev-mobile`, `dev-dados`, `dev-infra`)**: implementam submodules, migrations e workflows em arquivos exclusivos.
- **QA (`qa`)**: traduz cenários Gherkin (`.feature`) de `03-prototype/` para testes automatizados na linguagem alvo e executa `/verificar`.
- **Segurança/Revisão (`sec-review`)**: revisa permissões (`roles/`), segredos, dependências e riscos.

## Catálogo de comandos

| Comando | Ferramenta | Quando usar |
|---|---|---|
| `/status` | `code_status` | resumo de versão, status de `04-infrastructure`, subprojetos, backlog, sprint, cobertura e erros |
| `/pendentes` | `code_pendentes` | lista rapidamente o que de `02-architect/` e `03-prototype/` ainda falta implementar |
| `/listar` | `code_list` | lista arquivos de `05-code/` com referências extraídas |
| `/buscar` | `code_find` | busca texto ou identificador em `05-code/` |
| `/abrir` | `code_get` | lê um arquivo de `05-code/` |
| `/origem` | `code_origin` | lê artefato de origem em `01-gather/`, `02-architect/`, `03-prototype/` ou `04-infrastructure/` |
| `/validar` | `code_validate` | valida aderência a `04-infrastructure`, `VERSION` única, vínculos 01/02/03, CQRS, clones e ondas |
| `/portao` | `code_validate {portao:true}` | compara cobertura contra `tmp/05-code/baseline.json` |
| `/grafo` | `code_graph` | grafo derivado `05-code` → `04-infrastructure` → `03-prototype` → `02-architect` → `01-gather` |
| `/rastreabilidade` | `code_rastreabilidade` | matriz derivada de cobertura por módulo e artefato |
| `/referencias` | `code_references` | lista arquivos de `05-code/` que citam um identificador |
| `/refs` | `code_refs` | lista referências de saída de um arquivo de `05-code/` |
| `/marcas` | `code_marca` | lista marcas inline `!!`, `@@`, `##` |
| `/concluir-marca` | `code_marca {acao:"concluir"}` | remove marcador e comentário preservando texto anterior |
| `/todo` | `code_todo` | lista `05-code/TODO.md` |
| `/limpar-todo` | `code_todo {acao:"limpar"}` | remove duplicatas e referências mortas |
| `/diff` | `code_diff` | confere alterações em `05-code/` por git (leitura) |
| `/revisar` | `code_review {acao:"diagnostico"}` | diagnóstico paginado com cursor |
| `/revisar-arquivo` | `code_review {acao:"arquivo"}` | lê faixa de linhas |
| `/revisar-diff` | `code_review {acao:"diff"}` | revisa apenas arquivos alterados |
| `/registrar` | `code_review {acao:"registrar"}` | anexa achado normalizado em `05-code/TODO.md` |
| `/revisar-tudo` | `code_revisao {acao:"iniciar"}` | grava journal por hash em `tmp/05-code/revisao.json` |
| `/diff-revisao` | `code_revisao {acao:"diff"}` | lista apenas arquivos alterados |
| `/concluir-revisao` | `code_revisao {acao:"concluir"}` | fecha journal e lista diff real |
| `/semear` | `code_scaffold` | cria `VERSION`, `README.md`, `AGENTS.md`, `TODO.md` e workflows `alpha`/`beta`/`prod` + `release-tag` |
| `/versao` | `code_versao` | gerencia versão única SemVer (`05-code/VERSION`), sincroniza projetos/packages e gera comandos `git tag v<VERSION>` |
| `/backlog` | `code_backlog` | deriva/lista backlog Scrum em `tmp/05-code/scrum/backlog.json` |
| `/sprint` | `code_sprint` | cria sprint, planeja ondas paralelas sem conflito e integra onda |
| `/tarefa` | `code_tarefa` | cria/atualiza tarefa Scrum com papel, arquivos exclusivos, dependências e DoD |
| `/pr` | `code_pr` | registra branch/PR e devolve comandos `gh` de criação e aplicação/merge |
| `/escrever` | `code_write` | grava arquivo em `05-code/` com diff e validação |
| `/escrever-lote` | `code_write_lote` | grava vários arquivos em `05-code/` e valida uma vez |
| `/patch` | `code_patch` | substitui trecho exato em `05-code/` |
| `/verificar` | `code_verificar` | executa build e testes dos subprojetos declarados em `04-infrastructure/subprojetos.json` |
| `/meta` | `code_meta` | mostra prioridade herdada de `01-gather/` e normaliza blocos legados |
| `/ajuda` | `code_ajuda` | imprime regras e catálogo |
| `/gravar-agents` | `code_ajuda {gravar:true}` | gera `05-code/AGENTS.md` curto |

## Como executar fora do DSH

### MCP stdio

```json
{
  "mcpServers": {
    "05-code": {
      "command": "node",
      "args": ["<repo>/skills-and-tools/05-code/bin/mcp.js", "--root", "<projeto>"]
    }
  }
}
```

### CLI JSON

```bash
node bin/code.js tools
node bin/code.js call code_status --root <projeto>
node bin/code.js call code_validate --json '{"portao":true}' --root <projeto>
```

## Referências

- `references/scrum.md` — papéis, ondas paralelas, PR obrigatório e Definition of Done
- `references/releases-ab.md` — workflows `alpha`/`beta`/`prod`, `git tag v<VERSION>` e A/B
- `references/qualidade.md` — validação em 3 camadas, CQRS/EDA, versão lockstep e rastreabilidade derivada
