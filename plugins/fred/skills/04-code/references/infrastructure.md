# Infrastructure, Stack & Submodules Git (04-code — Sprint 0)

> documento obrigatório e bloqueante na entrada da fase 04 (Sprint 0), antes de liberar a execução autônoma do Time Scrum em paralelo.

## Por que `infrastructure.md` fica na fase 04 (e não na 02)

- `01-gather/04-rules/` registra os **requisitos não funcionais (NFRs)** em linguagem de problema (latência, escala, offline, segurança/LGPD, plataformas, teto de custo).
- `02-architect/` permanece 100% agnóstico de tecnologia (arquitetura conceitual do negócio).
- `03-prototype/` valida telas, relatórios, processos BPM, `arktype`, queries/DML em SQLite `:memory:` e regras de negócio antes de comprometer stack.
- `04-code/infrastructure.md` (em inglês para não confundir com `02-architect`) consolida as decisões concretas de tecnologia e infraestrutura sem contaminar o domínio.

## Revisão Contínua de Infraestrutura (`revisao-infra` — não é única!)

A revisão de infraestrutura acontece na entrada da fase `04-code` **e automaticamente a cada vez que o produto evolui**:

1. Ao entrar na fase `04-code` (ou sempre que novos NFRs em `01-gather/04-rules/` ou novos módulos em `02-architect/` aumentarem a complexidade), o motor entra em modo **`revisao-infra`** (`escopoMudou: true`, listando `novosNfrs` e `novosModulos`).
2. O **Tech Lead** reavalia se a infraestrutura atual ainda comporta o novo escopo e, quando necessário, **apresenta 2 a 3 opções comparadas de evolução** (ex.: adicionar mensageria/fila, cache, novo subprojeto mobile Swift/Kotlin, migrar banco/provedor, prós/contras e custo estimado).
3. A pessoa discute, escolhe ou confirma manter a infra atual; a LLM atualiza `04-code/infrastructure.md` e `04-code/subprojetos.json`.
4. Ao confirmar com **`/aprovar-infra`** (`code_infra {acao:"aprovar"}`), o motor grava o hash da infra **e o `escopoHash`** em `tmp/04-code/infra.json` e libera o modo **`autonomo`** (Sprints sem micro-aprovações).
5. Se `infrastructure.md`, `subprojetos.json`, ou os NFRs/módulos mudarem depois, o motor volta automaticamente para `revisao-infra` antes da próxima sprint.

## O que `04-code/infrastructure.md` precisa responder

1. **Opções avaliadas e justificativa** frente aos NFRs de `01-gather/04-rules/`.
2. **Subprojetos e submodules git** (`04-code/subprojetos.json`): um submodule por unidade implantável (ex.: `04-code/api/` em Rust ou TypeScript, `04-code/web/` em Vite/TS, `04-code/ios/` em Swift, `04-code/android/` em Kotlin, `04-code/infra/`).
3. **Persistência, migrations, mensageria e motor de processos BPM** mapeando `entities/`, `statements/`, `queries/`, `events/` e `processes/` de `02-architect/` (e os contratos tipados de `03-prototype/src/data/{types,schema,queries,statements}/*.ts`). **Migrations de banco existem exclusivamente na fase `04-code`** — nunca em `02-architect/` nem em `03-prototype/`.
4. **Infraestrutura e hospedagem** para os ambientes `alpha`, `beta` e `prod`.
5. **Estratégia de tradução dos testes Gherkin** de `03-prototype/` para cada linguagem alvo.
6. **Estratégia de testes A/B** (feature flags derivadas de `02-architect/*/config/` e/ou traffic split na borda).
