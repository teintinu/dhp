# Fred (`@teintinu/dhp-fred`)

> plugin único para o DeepSeek Harness (DSH) que consolida as 4 fases (`01-gather` → `02-architect` → `03-prototype` → `04-code`) com trava de fase em runtime, portões de avanço e time Scrum paralelo na fase `04-code`.

Este bundle é **gerado** a partir das fontes únicas em `skills-and-tools/{01-gather,02-architect,03-prototype,04-code,fred}` via `node skills-and-tools/fred/scripts/build.mjs`. Não edite `index.js`, `lib/` nem `skills/` diretamente.

## O que oferece

- **Preset único `Fred (4 fases)`**, começando sempre por `01-gather`.
- **Quatro skills carregadas** (`01-gather`, `02-architect`, `03-prototype`, `04-code`) e todas as ferramentas (`pipeline_*`, `req_*`, `arch_*`, `proto_*`, `code_*`).
- **Trava de fase em runtime**: consulta de fases anteriores é sempre permitida; escrita fora da fase ativa é bloqueada até o avanço via portão (`/avancar`) ou reabertura explícita (`/reabrir-fase`).
- **Escopo seletivo** na transição `01 → 02` + ferramenta `/pendentes` (`arch_pendentes`) para acompanhar o que já está ou falta em `02-architect/`.
- **Protótipo único Vite + TypeScript + Bun** em `03-prototype/` com SQLite `:memory:` em TypeScript + `arktype` (`types/*.ts`, `schema/*.ts`, `queries/*.ts`, `statements/*.ts`), simulador/Inspetor BPM, `/pendentes` e testes Gherkin + `bun:test`.
- **Time Scrum paralelo** em `04-code/` com Sprint 0 (`infrastructure.md` + `/aprovar-infra`), versão única SemVer (`VERSION` + `/versao`), migrations exclusivas da fase 04, manifesto de submodules git (`subprojetos.json`) e workflows GitHub Actions (`alpha`, `beta`, `prod` + A/B).
- **Git independente na fase 04 com PR obrigatório**: o time pode criar worktrees/branches e executar `git add`/`commit`/`push`/tags livremente, mas sempre cria o PR e aplica/mergea o PR para registrar cada mudança no histórico do GitHub.
