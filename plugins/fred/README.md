# Fred — Plugin Unificado DSH (`@teintinu/dhp-fred`)

> Plugin único do DeepSeek Harness que conduz o ciclo completo em **5 fases**: `01-gather` → `02-architect` → `03-prototype` → `04-infrastructure` → `05-code`.

Este bundle é **gerado** a partir das fontes únicas em `skills-and-tools/{01-gather,02-architect,03-prototype,04-infrastructure,05-code,fred}` via `node skills-and-tools/fred/scripts/build.mjs`. Não edite os arquivos gerados manualmente.

## Destaques

- **Início garantido em `01-gather`** mesmo quando pastas de fases posteriores já existem.
- **Trava de fase em runtime**: fases anteriores são somente leitura; escrita fora da fase ativa é bloqueada.
- **Escopo seletivo** na transição `01 → 02`, ferramenta `/pendentes` (`arch_pendentes`) e prefixos numéricos `<NN>-<id>.md` (Opção A via `/ordenar`) herdados de `01-gather/` sem alterar identificadores.
- **Protótipo único Vite + TypeScript + Bun** em `03-prototype/` com SQLite `:memory:` em TypeScript + `arktype`, simulador/Inspetor BPM, `/pendentes` e testes Gherkin + `bun:test`.
- **Revisão contínua de infraestrutura** em `04-infrastructure/` (`infrastructure.md`, `subprojetos.json`, `experimentos.md`, `/aprovar-infra`) reativada sempre que novos NFRs/módulos aumentarem a complexidade.
- **Time Scrum paralelo 100% autônomo** em `05-code/` com versão única SemVer (`05-code/VERSION` + `/versao` + `git tag v<VERSION>` exclusiva da fase 05), migrations reais de banco, submodules git e workflows GitHub Actions (`alpha`, `beta`, `prod` + A/B).
- **Git independente na fase `05-code` com PR obrigatório**: worktrees/branches/commits/tags livres, sem push direto em `main`/`master` (sempre criar e aplicar/mergear o PR).
