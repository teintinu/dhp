# Skill 03-prototype

> skill portátil e ferramentas `proto_*` para criar, simular e validar o protótipo navegável Vite + TypeScript + Bun em `03-prototype/`, com motor BPM em memória e testes Gherkin + `bun:test`.

Este pacote é a fonte única da skill `03-prototype`. O plugin único `fred` (DSH e Antigravity) usa cópias geradas daqui.

## Conteúdo

- `SKILL.md` — instruções e protocolo da fase `03-prototype`
- `references/` — estrutura, simulador BPM, Gherkin/`bun:test` e qualidade
- `templates/app/` — template do app único Vite + TypeScript + Bun com barra superior (protótipo, variante, role, cenário, testcase, tamanho de tela) e Inspetor de Processos BPM
- `lib/engine.js` e `lib/toolset.js` — motor `proto_*` sem dependência externa
- `bin/prototype.js` — CLI JSON
- `bin/mcp.js` — servidor MCP stdio

## CLI

```bash
node bin/prototype.js tools
node bin/prototype.js proto_status --root /caminho/do/projeto
node bin/prototype.js proto_validate --json '{"portao":true}' --root /caminho/do/projeto
```

## MCP

```json
{
  "mcpServers": {
    "03-prototype": {
      "command": "node",
      "args": ["/caminho/para/skills-and-tools/03-prototype/bin/mcp.js", "--root", "/caminho/do/projeto"]
    }
  }
}
```

## Build e testes

```bash
node scripts/build.mjs --check
node scripts/build.mjs --dist
node --test test/*.test.js
```
