# 04-infrastructure

> skill portátil e ferramentas `infra_*` para definir e revisar continuamente a infraestrutura técnica em `04-infrastructure/` antes da implementação autônoma em `05-code/`.

Este pacote é a fonte única da skill `04-infrastructure`. O plugin unificado Fred (`plugins/fred` e `antigravity/fred`) usa cópias geradas daqui.

## O que a fase 04-infrastructure entrega

- `04-infrastructure/infrastructure.md`: opções comparadas frente aos NFRs de `01-gather/04-rules/`, stack escolhida por subprojeto, banco de dados, estratégia de migrations (executadas em `05-code/`), hospedagem, CI/CD (`alpha`/`beta`/`prod`), observabilidade e segurança.
- `04-infrastructure/subprojetos.json`: manifesto declarativo dos submodules git (sem gerar código ainda).
- `04-infrastructure/experimentos.md`: plano de testes A/B (feature flags + traffic splitting).
- Revisão contínua por hash duplo (`infraHash` + `escopoHash`) em `tmp/04-infrastructure/aprovacao.json`: sempre que requisitos/RNFs de `01-03` crescerem, o motor exige nova revisão e `/aprovar-infra`.

## Uso rápido

```bash
node bin/infra.js tools
node bin/infra.js call infra_status --root /caminho/do/projeto
node bin/mcp.js --root /caminho/do/projeto
```

## Build e testes

```bash
node scripts/build.mjs --check
node scripts/build.mjs --dist
node --test test/*.test.js
```
