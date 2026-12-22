# dhp — Fred e plugins

Pipeline unificado **Fred** em 5 fases (`01-gather` → `02-architect` → `03-prototype` → `04-infrastructure` → `05-code`) e plugins utilitários para [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) e **Google Antigravity**.

O índice do market DSH fica na raiz e é publicado pelo GitHub Pages:

```text
https://teintinu.github.io/dhp/index.json
```

## O ciclo Fred em 5 fases

```text
01-gather  →  02-architect  →  03-prototype  →  04-infrastructure  →  05-code
```

| Fase | Pasta | Modo | O que entrega |
|---|---|---|---|
| **01-gather** | `01-gather/` | Interativo | Levantamento do **problema** em markdown (produto, glossário, features, critérios, regras e **requisitos não funcionais — NFRs** em `04-rules/`, personas, jornadas, cenários, casos). Zero código, zero stack. Prioridade controlada pelo PO via prefixos numéricos (`01-`, `02-`…). |
| **02-architect** | `02-architect/` | Interativo | **Arquitetura conceitual de negócio** (módulos semânticos, processos BPM, statements, events, queries, entities, types, roles, ui, config, widgets). Sem tecnologia e sem migrations. Arquivos seguem `[<PREFIXO_NUMERICO>-]<IDENTIFICADOR>.md` (Opção A por pasta via `/ordenar`), onde o prefixo numérico é prioridade herdada de `01-gather/` e nunca faz parte do identificador. Suporta escopo seletivo e `/pendentes` (`arch_pendentes`). |
| **03-prototype** | `03-prototype/` | Interativo | **App único Vite + TypeScript + Bun** com barra superior (protótipo, variante, persona/role, cenário fake, testcase, tamanho de tela), **SQLite em memória (`bun:sqlite`, `:memory:`)** em **TypeScript + `arktype` + SQL em template strings** (`types/*.ts`, `schema/*.ts`, `queries/*.ts`, `statements/*.ts`, sem `.sql` e sem migrations), **Simulador e Inspetor de Processos BPM**, `/pendentes` (`proto_pendentes`) e testes **Gherkin + `bun:test`** validando regras de negócio e permissões. |
| **04-infrastructure** | `04-infrastructure/` | Interativo (revisão contínua) | **Infraestrutura técnica e revisão contínua**: o Tech Lead compara 2–3 opções frente aos NFRs de `01-gather/04-rules/` e módulos de `02-architect/`, define `infrastructure.md` (stack, banco, estratégia de migrations, observabilidade, segurança, CI/CD `alpha`/`beta`/`prod`), `subprojetos.json` (manifesto declarativo dos submodules git em `05-code/<id>`) e `experimentos.md` (plano A/B). Sempre que a complexidade/RNFs crescerem, o hash de escopo dispara nova revisão até `/aprovar-infra` (`infra_aprovar`). |
| **05-code** | `05-code/` | 100% autônomo (Time Scrum paralelo) | **Time Scrum de agentes LLM em paralelo** (PO, SM/Gerente, Tech Lead, Devs por submodule em `05-code/<id>`, QA traduzindo Gherkin para a linguagem alvo, Segurança/Revisão), **migrations reais exclusivas da fase 05**, **versão única SemVer** (`05-code/VERSION` + `/versao` + **`git tag` `v<VERSION>` exclusiva da fase 05** via `workflows/release-tag.yml`), `/pendentes` (`code_pendentes`), workflows executáveis (`alpha` a cada push, `beta`, `prod` e testes A/B) e **Git independente com PR obrigatório** (worktrees/branches/commits/tags livres, **push direto em `main`/`master` bloqueado** — sempre criar e aplicar/mergear o PR). |

- **Início fixo e avanço explícito**: o Fred sempre inicia em `01-gather`, mesmo se pastas de fases posteriores já existirem; a transição entre fases só acontece com `/avancar` (`pipeline_avancar`) quando o portão estiver verde.
- **Trava de fase em runtime**: fases anteriores são sempre somente leitura; escrita fora da fase ativa é bloqueada até o portão ficar verde e avançar via `/avancar` ou reabrir explicitamente com `/reabrir-fase` (`pipeline_reabrir`).
- **Apenas estado consolidado & zero contadores/índices versionados**: os arquivos guardam somente a definição atual consolidada (sem histórico, changelog ou "antes/agora" — histórico pertence ao Git) e o estado operacional/derivado fica em `tmp/`, economizando tokens via ferramentas (`/status`, `/pendentes`, `/listar`, `/buscar`, `/rastreabilidade`) e evitando diffs ruidosos no Git.
- **Regra de Git**: todas as ferramentas (`req_*`, `arch_*`, `proto_*`, `infra_*`, `code_*`, `pipeline_*`) são livres de escrita no Git. Nas fases `01`, `02`, `03` e `04`, o agente só altera o Git com autorização explícita. Na fase `05-code` o time Scrum trabalha de modo independente em worktrees/branches (`git add`, `git commit`, `git tag`, `git push` em branch), mas **push direto em `main`/`master` é bloqueado** — toda entrega entra via PR criado e aplicado/mergeado no GitHub.

## Plugins publicados no market DSH

| Plugin | O que faz |
|---|---|
| [`@teintinu/dhp-fred`](plugins/fred) | **Fred (5 fases)**: plugin único instalável com as 5 skills, todos os motores (`req_*`, `arch_*`, `proto_*`, `infra_*`, `code_*`, `pipeline_*`), trava de fase e preset único |
| [`@teintinu/dhp-off-peak`](plugins/off-peak) | aviso da tarifa de pico da API DeepSeek e pausa automática até o horário fora de pico |
| [`@teintinu/dhp-anexar-comentario`](plugins/anexar-comentario) | cita trecho de arquivo com comentário anexado à mensagem |

*(Os pacotes antigos `plugins/01-gather`, `plugins/02-architect` e `plugins/prototipacao` foram consolidados em `@teintinu/dhp-fred` e removidos do repositório; apenas o plugin único permanece como plugin do pipeline no market.)*

### Instalar no DSH

1. No DSH, abra **Plugins → Discover**.
2. Clique em **Add index source** e cole `https://teintinu.github.io/dhp/index.json`.
3. Instale **Fred (5 fases)**.

## Instalar no Google Antigravity

O plugin nativo do Antigravity é gerado em [`antigravity/fred/`](antigravity/fred) com `plugin.json`, `mcp_config.json` (servidor MCP unificado), `rules/AGENTS.md`, `hooks.json` (`PreToolUse` `phase-guard.mjs`) e as 5 skills em *progressive disclosure*.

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

As cinco skills continuam independentes e portáteis em `skills-and-tools/`:

| Skill | Código | SKILL.md | Manifest | ZIP |
|---|---|---|---|---|
| `01-gather` | [`skills-and-tools/01-gather`](skills-and-tools/01-gather) | `.../01-gather/SKILL.md` | `.../01-gather/manifest.json` | `.../01-gather.zip` |
| `02-architect` | [`skills-and-tools/02-architect`](skills-and-tools/02-architect) | `.../02-architect/SKILL.md` | `.../02-architect/manifest.json` | `.../02-architect.zip` |
| `03-prototype` | [`skills-and-tools/03-prototype`](skills-and-tools/03-prototype) | `.../03-prototype/SKILL.md` | `.../03-prototype/manifest.json` | `.../03-prototype.zip` |
| `04-infrastructure` | [`skills-and-tools/04-infrastructure`](skills-and-tools/04-infrastructure) | `.../04-infrastructure/SKILL.md` | `.../04-infrastructure/manifest.json` | `.../04-infrastructure.zip` |
| `05-code` | [`skills-and-tools/05-code`](skills-and-tools/05-code) | `.../05-code/SKILL.md` | `.../05-code/manifest.json` | `.../05-code.zip` |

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
node skills-and-tools/04-infrastructure/bin/infra.js infra_status --root /caminho/do/projeto
node skills-and-tools/05-code/bin/code.js code_status --root /caminho/do/projeto
```

### Ambientes sem execução

Carregue o `SKILL.md` e os arquivos de `references/` da fase atual no contexto e trate os comandos `/...` como intenção, propondo diffs para confirmação.

## Desenvolvimento e verificação

```bash
node skills-and-tools/01-gather/scripts/build.mjs --check
node skills-and-tools/02-architect/scripts/build.mjs --check
node skills-and-tools/03-prototype/scripts/build.mjs --check
node skills-and-tools/04-infrastructure/scripts/build.mjs --check
node skills-and-tools/05-code/scripts/build.mjs --check
node skills-and-tools/fred/scripts/build.mjs --check

node --test skills-and-tools/01-gather/test/*.test.js
node --test skills-and-tools/02-architect/test/*.test.js
node --test skills-and-tools/03-prototype/test/*.test.js
node --test skills-and-tools/04-infrastructure/test/*.test.js
node --test skills-and-tools/05-code/test/*.test.js
node --test plugins/fred/test/*.test.js

node scripts/gerar-market.mjs
node scripts/verificar-market.mjs
```

A publicação é automática no push para `main` via `.github/workflows/pages.yml` em um único deploy.

## Licença

MIT.
