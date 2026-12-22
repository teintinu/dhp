# Infrastructure & Technical Stack — __PROJECT__

> decisões de linguagem, infraestrutura, persistência, migrations (exclusivas da fase 04), submodules git, CI/CD (`alpha`/`beta`/`prod`) e testes A/B da fase `04-code` (Sprint 0).

## 0. Opções Avaliadas e Decisão (Sprint 0)

> Preenchido pelo Tech Lead a partir dos NFRs de `01-gather/04-rules/`, do domínio em `02-architect/` e dos contratos de `03-prototype/`. Só avance para Sprints 1..N após `/aprovar-infra`.

- **NFRs determinantes (`01-gather/04-rules/`)**: definir
- **Opções comparadas (prós, contras e custo estimado)**: definir
- **Opção escolhida e justificativa**: definir

## 1. Subprojetos e Submodules Git

Lista sincronizada em `04-code/subprojetos.json`:

| Subprojeto | Caminho | Linguagem / Stack | Responsabilidade | Comando de build | Comando de teste |
|---|---|---|---|---|---|
| `core-api` | `04-code/core-api` | definir (ex.: TypeScript/Bun, Rust, Go) | módulos de negócio, BPM e API | definir | definir |
| `web-app` | `04-code/web-app` | definir (ex.: Vite + TypeScript) | telas e relatórios web | definir | definir |

## 2. Persistência, Migrations, Eventos e Processos BPM

- **Banco de dados**: definir
- **Migrations (exclusivas da fase 04)**: ferramenta, versionamento e estratégia de execução no deploy (derivadas de `02-architect/*/entities/` e `03-prototype/src/data/schema/*.ts`)
- **Mensageria / Eventos (`events/`)**: definir
- **Motor de Processos (`processes/`)**: definir

## 3. Infraestrutura e Canais de Release

- **Provedor de hospedagem**: definir
- **Alpha**: deploy automático a cada push via `.github/workflows/deploy-alpha.yml`
- **Beta**: promoção controlada para usuários beta via `.github/workflows/promote-beta.yml`
- **Prod**: promoção imutável do artefato validado em beta via `.github/workflows/promote-prod.yml`

## 4. Estratégia de Testes A/B

- **Atribuição**: determinística por usuário/sessão (`experimentos.md`)
- **Métricas e kill-switch**: definir

## 5. Tradução dos Casos Gherkin de `03-prototype/`

- Mapear cada `.feature` de `03-prototype/src/data/features/` e os contratos de `types/*.ts` / `queries/*.ts` / `statements/*.ts` para testes automatizados na linguagem alvo de cada subprojeto.

## 6. ADRs e Exclusões Justificadas

- Registre aqui desvios técnicos justificados em relação aos contratos conceituais de `02-architect/`.
