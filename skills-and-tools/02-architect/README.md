# Skill 02-architect

> skill portátil e ferramentas `arch_*` para manter a arquitetura conceitual da solução em `02-architect/`, sem depender do DeepSeek Harness.

Este pacote é a fonte única da skill `02-architect`. O plugin único `plugins/fred` usa uma cópia gerada daqui pelo build de `skills-and-tools/fred`; não existe mais plugin DSH separado para esta fase.

## Conteúdo

- `SKILL.md` — instruções para a LLM, comandos `/...`, estado, revisão e validação
- `references/` — estrutura, gramática, processo, processos, cqrs, ui e qualidade
- `templates/` — índice de módulos, AGENTS, TODO, processo, statement, evento, query, entidade, tipo, role, ui, config e widget
- `lib/engine.js` — motor das ferramentas `arch_*`
- `lib/toolset.js` — catálogo das ferramentas sem Host
- `bin/architect.js` — CLI JSON
- `bin/mcp.js` — servidor MCP stdio

## CLI

```bash
node bin/architect.js tools
node bin/architect.js arch_status --root /caminho/do/projeto
node bin/architect.js arch_validate --json '{"portao":true}' --root /caminho/do/projeto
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
    "02-architect": {
      "command": "node",
      "args": ["/caminho/para/skills-and-tools/02-architect/bin/mcp.js", "--root", "/caminho/do/projeto"]
    }
  }
}
```

O servidor expõe as 21 ferramentas `arch_*` do plugin, com o mesmo schema.

## Comandos

Leitura: `/status`, `/buscar`, `/abrir`, `/listar`, `/validar`, `/portao`, `/grafo`, `/referencias`, `/requisitos`, `/marcas`, `/concluir-marca`, `/todo`, `/diff`.
Revisão: `/revisar`, `/revisar-arquivo`, `/registrar`, `/revisar-tudo`, `/diff-revisao`, `/concluir-revisao`, `/revisar-diff`.
Escrita: `/semear`, `/modulos`, `/escrever`, `/escrever-lote`, `/patch`, `/refs`, `/meta`, `/limpar-todo`, `/gravar-agents`, `/ajuda`.

O catálogo completo, com a ferramenta de cada comando, sai de `arch_ajuda` e é o mesmo do `SKILL.md`, do preset e do `AGENTS.md` gerado.

## Regras específicas da fase

- `02-architect/README.md` é o índice de módulos versionado; é a única exceção ao "sem README de pasta".
- A prioridade pertence à fase 01 e é herdada das features citadas em `**features.**`; em 02 não existe `Importância`/`Prioridade` no markdown (quando refletida, só nos nomes de arquivos/pastas).
- `!!`, `@@` e `##` são marcas inline depois de texto na mesma linha; `##` nunca é reconhecido no início da linha.
- O estado operacional fica em `tmp/02-architect/` (`revisao.json`, `baseline.json`); backups em `tmp/.req-backup/`.
- A revisão é incremental por hash e não altera documentos; o cursor de lote é `arquivo:linha`.
- `01-gather/` é somente leitura nesta fase.
- O agente não executa `git add`, `git commit` nem `git push` sem pedido explícito.

## Publicação

O workflow de Pages publica:

- `https://teintinu.github.io/dhp/skills-and-tools/02-architect/SKILL.md`
- `https://teintinu.github.io/dhp/skills-and-tools/02-architect/manifest.json`
- `https://teintinu.github.io/dhp/skills-and-tools/02-architect.zip`

## Build

```bash
node scripts/build.mjs --check  # valida que a skill é fonte única do plugin único
node scripts/build.mjs --dist   # gera dist/ para publicação
```

A fonte é sempre este diretório; as cópias usadas pelo plugin único são geradas por `node skills-and-tools/fred/scripts/build.mjs` (valide com `--check`).
