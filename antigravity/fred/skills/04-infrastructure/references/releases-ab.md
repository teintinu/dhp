# Estratégia de Releases (Alpha / Beta / Prod) e Testes A/B

A fase `04-infrastructure` define a estratégia e governança dos canais de entrega; os workflows executáveis (`.github/workflows/*.yml` e `VERSION`) são gerados e operados na fase `05-code/`.

## Canais de entrega

| Canal | Público | Gatilho | Regra |
|---|---|---|---|
| `alpha` | Time / LLM | Automático a cada push/merge na fase `05-code` | Roda após build, testes e portões verdes |
| `beta` | Usuários beta / early adopters | Promoção controlada (workflow manual ou release) | Mesmo artefato validado em `alpha` + smoke tests |
| `prod` | Usuários finais | Promoção explícita a partir de `beta` | Imutável, com plano de rollback e tag `v<VERSION>` |

## Testes A/B (`04-infrastructure/experimentos.md`)

1. **Feature flags / variantes no aplicativo** (alinhadas a `02-architect/*/config/`): atribuição determinística por `hash(userId + experimentoId) % 100`, telemetria de exposição e conversão.
2. **Traffic splitting de deploy (`A` vs `B`)**: roteamento percentual em `beta` ou `prod` entre revisões imutáveis, com kill-switch instantâneo para voltar 100% ao controle.
