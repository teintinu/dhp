# Skill 04-code

> skill portátil e ferramentas `code_*` para transformar `01-gather/` + `02-architect/` + `03-prototype/` em software executável via time Scrum de agentes LLM em paralelo, com arquitetura técnica explícita, submodules por subprojeto e CI/CD para `alpha`, `beta`, `prod` e testes A/B.

Este pacote é a fonte única da skill `04-code`. O plugin único `fred` (DSH e Antigravity) usa cópias geradas daqui.

## CLI

```bash
node bin/code.js tools
node bin/code.js code_status --root /caminho/do/projeto
node bin/code.js code_validate --json '{"portao":true}' --root /caminho/do/projeto
```

## MCP

```json
{
  "mcpServers": {
    "04-code": {
      "command": "node",
      "args": ["/caminho/para/skills-and-tools/04-code/bin/mcp.js", "--root", "/caminho/do/projeto"]
    }
  }
}
```
