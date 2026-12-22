# Fred — Plugin Nativo Google Antigravity

> Plugin nativo do Google Antigravity para o pipeline **Fred** de 5 fases (`01-gather` → `02-architect` → `03-prototype` → `04-infrastructure` → `05-code`).

## Estrutura

- `plugin.json` — manifesto nativo Antigravity
- `mcp_config.json` + `bin/mcp.js` — servidor MCP stdio unificado expondo `pipeline_*`, `req_*`, `arch_*`, `proto_*`, `infra_*` e `code_*` com trava de fase em runtime
- `rules/AGENTS.md` — protocolo das 5 fases (interativo em `01`–`04`; Time Scrum paralelo autônomo via `invoke_subagent` em `05-code`)
- `hooks.json` + `scripts/phase-guard.mjs` — guardrail `PreToolUse` bloqueando escrita fora da fase ativa, exigindo confirmação para `git add`/`commit`/`push`/`tag` nas fases `01`–`04` e, na fase `05-code`, liberando Git em branches/worktrees enquanto **bloqueia (`deny`) push direto para `main`/`master`** (PR obrigatório)
- `skills/{01-gather,02-architect,03-prototype,04-infrastructure,05-code}/` — as 5 skills em *progressive disclosure*

## Como instalar em um projeto

1. Copie `antigravity/fred/` (ou instale via ZIP publicado no GitHub Pages).
2. Aponte o servidor MCP `fred` em `mcp_config.json` para `bin/mcp.js --root <raiz-do-projeto>`.
3. Inicie a sessão com `/pipeline` (`pipeline_status`) — o Fred começa em `01-gather`.
