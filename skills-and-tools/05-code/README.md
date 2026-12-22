# 05-code

> skill portátil e ferramentas `code_*` para a implementação 100% autônoma em `05-code/` por time Scrum paralelo de agentes LLM, lendo `01-gather/`, `02-architect/`, `03-prototype/` e `04-infrastructure/` em modo somente leitura.

Este pacote é a fonte única da skill `05-code`. O plugin unificado Fred (`plugins/fred` e `antigravity/fred`) usa cópias geradas daqui.

## O que a fase 05-code entrega

- Submodules Git em `05-code/<subprojeto>/` implementando cada subprojeto declarado em `04-infrastructure/subprojetos.json`
- Migrations de banco reais (exclusivas da fase `05-code`) e tradução dos testes Gherkin de `03-prototype/`
- Versionamento único lockstep SemVer (`05-code/VERSION` + `code_versao`) e `git tag` anotada `v<VERSION>` automática
- Workflows executáveis (`05-code/workflows/deploy-alpha.yml`, `promote-beta.yml`, `promote-prod.yml`, `release-tag.yml`)
- Time Scrum paralelo com estado volátil fora do Git (`tmp/05-code/scrum/`) e entregas via branch + PR obrigatório (push direto na `main`/`master` bloqueado)

## Uso rápido

```bash
node bin/code.js tools
node bin/code.js call code_status --root /caminho/do/projeto
node bin/mcp.js --root /caminho/do/projeto
```

## Build e testes

```bash
node scripts/build.mjs --check
node scripts/build.mjs --dist
node --test test/*.test.js
```
