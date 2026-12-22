# Infrastructure & Technical Stack — __PROJECT__

> decisões de linguagem, infraestrutura, persistência, estratégia de migrations (executadas exclusivamente em `05-code/`), submodules git, estratégia de CI/CD (`alpha`/`beta`/`prod`) e testes A/B da fase `04-infrastructure`.

## 0. Opções Avaliadas e Decisão

> Preenchido pelo Tech Lead a partir dos NFRs de `01-gather/04-rules/`, do domínio em `02-architect/` e dos contratos de `03-prototype/`. Reavaliado continuamente sempre que a complexidade crescer; confirme com `/aprovar-infra`.

- **NFRs determinantes (`01-gather/04-rules/`)**: definir
- **Opções comparadas (prós, contras e custo estimado)**: definir
- **Opção escolhida e justificativa**: definir

## 1. Subprojetos e Submodules Git

Manifesto sincronizado em `04-infrastructure/subprojetos.json` (caminhos de código em `05-code/<id>`):

| Subprojeto | Caminho em 05-code | Linguagem / Stack | Módulos de 02 | Comando de build | Comando de teste |
|---|---|---|---|---|---|
| `core-api` | `05-code/core-api` | definir (ex.: TypeScript/Bun, Rust, Go) | definir | definir | definir |
| `web-app` | `05-code/web-app` | definir (ex.: Vite + TypeScript) | definir | definir | definir |

## 2. Persistência, Estratégia de Migrations, Eventos e Processos BPM

- **Banco de dados**: definir
- **Estratégia de migrations (executadas exclusivamente em `05-code/`)**: ferramenta, versionamento, rollback e execução no deploy a partir de `02-architect/*/entities/` e `03-prototype/src/data/schema/*.ts`
- **Mensageria / Eventos (`events/`)**: definir
- **Motor de Processos (`processes/`)**: definir

## 3. Infraestrutura e Estratégia de Canais de Release

- **Provedor de hospedagem e rede**: definir
- **Observabilidade e segurança/LGPD**: definir
- **Alpha**: deploy automático a cada push/merge na fase `05-code` (`05-code/workflows/deploy-alpha.yml`)
- **Beta**: promoção controlada para usuários beta (`05-code/workflows/promote-beta.yml`)
- **Prod**: promoção imutável do artefato validado em beta (`05-code/workflows/promote-prod.yml`) com `git tag v<VERSION>` automática (`05-code/workflows/release-tag.yml`)

## 4. Estratégia de Testes A/B

- **Atribuição**: determinística por usuário/sessão (`04-infrastructure/experimentos.md`)
- **Métricas e kill-switch**: definir

## 5. Diretrizes de Tradução dos Casos Gherkin de `03-prototype/`

- Mapear cada `.feature` de `03-prototype/src/data/features/` e os contratos tipados (`types/*.ts`, `schema/*.ts`, `queries/*.ts`, `statements/*.ts`) para testes automatizados na linguagem alvo em `05-code/`.

## 6. ADRs e Exclusões Justificadas

- Registre aqui decisões técnicas e desvios justificados em relação aos contratos conceituais de `02-architect/`.
