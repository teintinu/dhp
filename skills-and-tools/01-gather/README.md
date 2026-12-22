# Skill 01-gather

> skill portátil e ferramentas `req_*` para levantar, revisar e validar requisitos em `01-gather/`, sem depender do DeepSeek Harness.

Este pacote é a fonte única da skill `01-gather`. O plugin único `plugins/fred` usa uma cópia gerada daqui pelo build de `skills-and-tools/fred`; não existe mais plugin DSH separado para esta fase.

## Conteúdo

- `SKILL.md` — instruções para a LLM
- `references/` — gramática, processo, princípios, qualidade, integrações e auditoria do problema
- `templates/` — produto, cards de feature, critério, regra, jornada, cenário, caso, termo e integração
- `lib/toolset.js` — catálogo das ferramentas `req_*` sem Host
- `bin/gather.js` — CLI JSON
- `bin/mcp.js` — servidor MCP stdio

## CLI

```bash
node bin/gather.js tools
node bin/gather.js req_status --root /caminho/do/projeto
node bin/gather.js req_validate --json '{"portao":true}' --root /caminho/do/projeto
```

O root padrão é o diretório atual. A saída é o JSON/texto da ferramenta.

## MCP

```bash
node bin/mcp.js --root /caminho/do/projeto
```

Exemplo de configuração de cliente MCP:

```json
{
  "mcpServers": {
    "01-gather": {
      "command": "node",
      "args": ["/caminho/para/skills-and-tools/01-gather/bin/mcp.js", "--root", "/caminho/do/projeto"]
    }
  }
}
```

O servidor expõe as mesmas ferramentas `req_*` do plugin, com o mesmo schema.

## Publicação

O workflow de Pages publica:

- `https://teintinu.github.io/dhp/skills-and-tools/01-gather/SKILL.md`
- `https://teintinu.github.io/dhp/skills-and-tools/01-gather/manifest.json`
- `https://teintinu.github.io/dhp/skills-and-tools/01-gather.zip`

## Build

```bash
node scripts/build.mjs --check  # valida que a skill é fonte única do plugin único
node scripts/build.mjs --dist   # gera dist/ para publicação
```

A fonte é sempre este diretório; as cópias usadas pelo plugin único são geradas por `node skills-and-tools/fred/scripts/build.mjs` (valide com `--check`).
