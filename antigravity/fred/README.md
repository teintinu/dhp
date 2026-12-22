# Plugin Antigravity — Fred

> plugin nativo do Google Antigravity para o pipeline de 4 fases (`01-gather` → `02-architect` → `03-prototype` → `04-code`).

## O que inclui

- `plugin.json` — manifesto nativo Antigravity
- `mcp_config.json` + `bin/mcp.js` — servidor MCP stdio unificado expondo `pipeline_*`, `req_*`, `arch_*`, `proto_*` e `code_*` com trava de fase em runtime
- `rules/AGENTS.md` — protocolo das 4 fases (interativo em 01–03; Time Scrum paralelo via `invoke_subagent` em `04-code`)
- `hooks.json` + `scripts/phase-guard.mjs` — guardrail `PreToolUse` bloqueando escrita fora da fase ativa, exigindo confirmação para `git add`/`commit`/`push` nas fases 01–03 e liberando Git independente na fase 04 (com a regra de sempre criar e aplicar/mergear o PR)
- `skills/{01-gather,02-architect,03-prototype,04-code}/` — as 4 skills em *progressive disclosure*

## Como instalar em um projeto

### Opção 1 — Por projeto (`.agents/plugins.json`)
No repositório do seu produto, crie `.agents/plugins.json` apontando para o diretório `antigravity` deste clone:

```json
{
  "entries": [
    { "path": "/caminho/para/dhp/antigravity", "include_only": ["fred"] }
  ]
}
```

### Opção 2 — Global (`~/.gemini/config/plugins/`)
Copie ou crie symlink de `antigravity/fred` em `~/.gemini/config/plugins/fred` (ou registre em `~/.gemini/config/plugins.json`).

Este diretório é **gerado** a partir das fontes únicas em `skills-and-tools/` via `node skills-and-tools/fred/scripts/build.mjs`.
