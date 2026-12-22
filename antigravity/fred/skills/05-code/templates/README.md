# __PROJECT__ · 05-code

> implementação executável gerada a partir de `01-gather/`, `02-architect/` e `03-prototype/` pelo time Scrum de agentes LLM.

## Como instalar, rodar e testar

1. Inicialize os submodules definidos em `04-infrastructure/subprojetos.json` (comandos gerados por `code_subprojetos`).
2. Consulte `04-infrastructure/infrastructure.md` para pré-requisitos de runtime e infraestrutura de cada subprojeto.
3. Rode a verificação unificada com `/verificar` (`code_verificar`).

## Ambientes

- **Alpha**: publicado automaticamente a cada push (`workflows/deploy-alpha.yml`).
- **Beta**: promovido para usuários beta (`workflows/promote-beta.yml`).
- **Prod**: promovido de forma imutável a partir de Beta (`workflows/promote-prod.yml`), com suporte a variantes A/B (`experimentos.md`).
