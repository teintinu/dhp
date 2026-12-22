# dhp — Fred e plugins

Pipeline unificado **Fred** em 4 fases (`01-gather` → `02-architect` → `03-prototype` → `04-code`) e plugins utilitários para [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) e **Google Antigravity**.

O índice do market DSH fica na raiz e é publicado pelo GitHub Pages:

```text
https://teintinu.github.io/dhp/index.json
```

## O ciclo Fred em 4 fases

```text
01-gather  →  02-architect  →  03-prototype  →  04-code
```

| Fase | Pasta | Modo | O que entrega |
|---|---|---|---|
| **01-gather** | `01-gather/` | Interativo | Levantamento do **problema** em markdown (produto, glossário, features, critérios, regras e **requisitos não funcionais — NFRs** em `04-rules/`, personas, jornadas, cenários, casos). Zero código, zero stack. Prioridade definida pela ordem nos prefixos (`01-`, `02-`…). |
| **02-architect** | `02-architect/` | Interativo | **Arquitetura conceitual de negócio** (módulos semânticos, processos BPM, statements, events, queries, entities, types, roles, ui, config, widgets). Sem tecnologia e sem migrations. Suporta recorte/escopo seletivo de features e ferramenta `/pendentes` (`arch_pendentes`). |
| **03-prototype** | `03-prototype/` | Interativo | **App único Vite + TypeScript + Bun** com barra superior (protótipo, variante, persona/role, cenário fake, testcase, tamanho de tela), **SQLite em memória (`bun:sqlite`, `:memory:`)** em **TypeScript + `arktype` + SQL em template strings** (`types/*.ts` com `parse`/`format`/`convert`, `schema/*.ts`, `queries/*.ts` e `statements/*.ts` com `input`/`output` tipados, sem `.sql` e sem migrations), **Simulador e Inspetor de Processos BPM**, `/pendentes` (`proto_pendentes`) e testes **Gherkin + `bun:test`** validando regras de negócio e permissões (nunca software real). |
| **04-code** | `04-code/` | Revisão contínua de infra → Sprints autônomas | **Revisão de infra (`revisao-infra`)**: inicial e automática sempre que novos NFRs/módulos aumentarem a complexidade, com propostas comparadas em `infrastructure.md` + `subprojetos.json` (submodules git, linguagens, **migrations exclusivas desta fase**) até `/aprovar-infra`. **Sprints autônomas**: **Time Scrum de agentes LLM em paralelo** (PO, SM/Gerente, Tech Lead, Devs por submodule, QA traduzindo Gherkin para a linguagem alvo, Segurança/Revisão), **versão única SemVer** (`04-code/VERSION` + `/versao` + **`git tag` `v<VERSION>` exclusiva da fase 04** via `workflows/release-tag.yml`), `/pendentes` (`code_pendentes`), pipelines GitHub Actions (`alpha` a cada push, `beta`, `prod` e testes A/B) e **Git independente com PR obrigatório** (o time pode criar worktrees/branches e fazer add/commit/push livremente, mas **sempre cria o PR e aplica/merge o PR** para registrar cada mudança no histórico do GitHub). |

- **Início fixo e avanço explícito**: o Fred sempre inicia em `01-gather`, mesmo se pastas de fases posteriores já existirem; a transição entre fases só acontece com `/avancar` (`pipeline_avancar`) quando o portão estiver verde.
- **Trava de fase em runtime**: fases anteriores são sempre somente leitura; escrita fora da fase ativa é bloqueada até o portão ficar verde e avançar via `/avancar` (`pipeline_avancar`) ou reabrir explicitamente com `/reabrir-fase` (`pipeline_reabrir`).
- **Apenas estado consolidado & zero contadores/índices versionados**: os arquivos guardam somente a definição atual consolidada (sem histórico, changelog ou "antes/agora" — histórico pertence ao Git) e o estado operacional/derivado fica em `tmp/`, economizando tokens via ferramentas (`/status`, `/pendentes`, `/listar`, `/buscar`, `/rastreabilidade`) e evitando diffs ruidosos no Git.
- **Regra de Git**: todas as ferramentas (`req_*`, `arch_*`, `proto_*`, `code_*`, `pipeline_*`) são livres de escrita no Git (nunca rodam `git add`, `git commit`, `git push` ou `git tag`). Nas fases `01`, `02` e `03`, o agente só altera o Git com autorização explícita. Na fase `04-code` o time Scrum trabalha de modo independente: pode criar quantos worktrees/branches forem necessários e executar `git add`, `git commit`, `git push` e tags de release conforme precisar, **sempre criando o PR e aplicando/mergeando o PR** para registrar cada mudança no histórico do GitHub.

## Plugins publicados no market DSH

| Plugin | O que faz |
|---|---|
| [`@teintinu/dhp-fred`](plugins/fred) | **Fred (4 fases)**: plugin único instalável com as 4 skills, todos os motores (`req_*`, `arch_*`, `proto_*`, `code_*`, `pipeline_*`), trava de fase e preset único |
| [`@teintinu/dhp-off-peak`](plugins/off-peak) | aviso da tarifa de pico da API DeepSeek e pausa automática até o horário fora de pico |
| [`@teintinu/dhp-anexar-comentario`](plugins/anexar-comentario) | cita trecho de arquivo com comentário anexado à mensagem |

*(Os pacotes antigos `plugins/01-gather`, `plugins/02-architect` e `plugins/prototipacao` foram consolidados em `@teintinu/dhp-fred` e removidos do repositório; apenas o plugin único permanece como plugin do pipeline no market.)*

### Instalar no DSH

1. No DSH, abra **Plugins → Discover**.
2. Clique em **Add index source** e cole `https://teintinu.github.io/dhp/index.json`.
3. Instale **Fred (4 fases)**.

## Instalar no Google Antigravity

O plugin nativo do Antigravity é gerado em [`antigravity/fred/`](antigravity/fred) com `plugin.json`, `mcp_config.json` (servidor MCP unificado), `rules/AGENTS.md`, `hooks.json` (`PreToolUse` `phase-guard.mjs`) e as 4 skills em *progressive disclosure*.

No repositório do seu projeto, crie `.agents/plugins.json`:

```json
{
  "entries": [
    { "path": "/caminho/para/dhp/antigravity", "include_only": ["fred"] }
  ]
}
```

Ou baixe o pacote pronto publicado no Pages:
- `https://teintinu.github.io/dhp/skills-and-tools/fred-antigravity.zip`

## Skills portáteis (MCP, CLI e ZIP)

As quatro skills continuam independentes e portáteis em `skills-and-tools/`:

| Skill | Código | SKILL.md | Manifest | ZIP |
|---|---|---|---|---|
| `01-gather` | [`skills-and-tools/01-gather`](skills-and-tools/01-gather) | `.../01-gather/SKILL.md` | `.../01-gather/manifest.json` | `.../01-gather.zip` |
| `02-architect` | [`skills-and-tools/02-architect`](skills-and-tools/02-architect) | `.../02-architect/SKILL.md` | `.../02-architect/manifest.json` | `.../02-architect.zip` |
| `03-prototype` | [`skills-and-tools/03-prototype`](skills-and-tools/03-prototype) | `.../03-prototype/SKILL.md` | `.../03-prototype/manifest.json` | `.../03-prototype.zip` |
| `04-code` | [`skills-and-tools/04-code`](skills-and-tools/04-code) | `.../04-code/SKILL.md` | `.../04-code/manifest.json` | `.../04-code.zip` |

Base das URLs no GitHub Pages: `https://teintinu.github.io/dhp/skills-and-tools/`.

### Usar via MCP (unificado ou por fase)

```json
{
  "mcpServers": {
    "fred": {
      "command": "node",
      "args": ["/caminho/para/dhp/skills-and-tools/fred/bin/mcp.js", "--root", "/caminho/do/projeto"]
    }
  }
}
```

### Usar via CLI (sem MCP)

```bash
node skills-and-tools/fred/bin/fred.js tools
node skills-and-tools/fred/bin/fred.js pipeline_status --root /caminho/do/projeto
node skills-and-tools/03-prototype/bin/prototype.js proto_status --root /caminho/do/projeto
node skills-and-tools/04-code/bin/code.js code_status --root /caminho/do/projeto
```

### Ambientes sem execução

Carregue o `SKILL.md` e os arquivos de `references/` da fase atual no contexto e trate os comandos `/...` como intenção, propondo diffs para confirmação.

## Desenvolvimento e verificação

```bash
node skills-and-tools/01-gather/scripts/build.mjs --check
node skills-and-tools/02-architect/scripts/build.mjs --check
node skills-and-tools/03-prototype/scripts/build.mjs --check
node skills-and-tools/04-code/scripts/build.mjs --check
node skills-and-tools/fred/scripts/build.mjs --check

node --test skills-and-tools/01-gather/test/*.test.js
node --test skills-and-tools/02-architect/test/*.test.js
node --test skills-and-tools/03-prototype/test/*.test.js
node --test skills-and-tools/04-code/test/*.test.js
node --test plugins/fred/test/*.test.js

node scripts/gerar-market.mjs
node scripts/verificar-market.mjs
```

A publicação é automática no push para `main` via `.github/workflows/pages.yml` em um único deploy.

## Licença

MIT.
