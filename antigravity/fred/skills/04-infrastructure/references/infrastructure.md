# Infraestrutura, Stack, Submodules e Revisão Contínua

## Revisão contínua de infraestrutura

A infraestrutura não é definida apenas uma vez: conforme o produto cresce em novas ondas (`01-gather` → `02-architect` → `03-prototype`), os requisitos não funcionais (`01-gather/04-rules/`) ou o volume de módulos (`02-architect/`) podem exigir evolução da stack (por exemplo: sair de SQLite/monólito para Postgres + fila + worker dedicado, ou separar um novo submodule mobile).

1. **Inspeção automática de escopo**: `infra_status` e `infra_pendentes` calculam `escopoHash` sobre NFRs (`01-gather/04-rules/`), módulos/artefatos de `02-architect/` e itens de `03-prototype/`, comparando com `tmp/04-infrastructure/aprovacao.json`.
2. **Proposta comparativa**: na primeira definição ou quando `escopoMudou: true`, o Tech Lead apresenta **2 a 3 opções** comparando complexidade, aderência aos NFRs, risco operacional e custo estimado.
3. **Aprovação explícita**: após discutir e ajustar `04-infrastructure/infrastructure.md`, `04-infrastructure/subprojetos.json` e `04-infrastructure/experimentos.md`, a pessoa aprova com `/aprovar-infra` (`infra_aprovar {acao:"aprovar"}`) antes de avançar com `/avancar` para `05-code/`.

## Subprojetos como submodules Git

Cada subprojeto declarado em `04-infrastructure/subprojetos.json` vira um submodule em `05-code/<id>` (ex.: `05-code/api`, `05-code/web`, `05-code/ios`, `05-code/android`), mapeando explicitamente:

- `id`: identificador kebab-case
- `caminho`: `05-code/<id>`
- `linguagem`: stack/linguagem alvo (ex.: TypeScript/Bun, Rust, Go, Swift, Kotlin)
- `repositorio`: URL git do submodule
- `build` e `teste`: comandos locais executados por `code_verificar` na fase `05-code`
- `modulos`: módulos semânticos de `02-architect/` sob responsabilidade deste subprojeto

## Estratégia de Migrations (executadas exclusivamente em `05-code/`)

- `02-architect/` é puramente conceitual e `03-prototype/` usa SQLite `:memory:` sem migrations.
- `04-infrastructure/infrastructure.md` define a **estratégia** de migrations (ferramenta, versionamento, rollback, janela de deploy zero-downtime).
- Os arquivos de migration reais e sua execução no banco ocorrem **exclusivamente em `05-code/`**.
