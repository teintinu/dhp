# Qualidade e Validação em 3 Camadas (`04-infrastructure`)

1. **Erros bloqueantes (camada 1)**:
   - `04-infrastructure/infrastructure.md` ausente ou contendo placeholders pendentes (`definir`, `TBD`, `TODO:`);
   - `04-infrastructure/subprojetos.json` ausente, inválido ou sem subprojetos declarados;
   - `subprojetos.json` citando módulo inexistente em `02-architect/` ou caminho fora de `05-code/`;
   - referência em crase ou `@gather`/`@arch`/`@proto` apontando para identificador inexistente em `01-03`;
   - clone/duplicata de subprojeto ou ADR no mesmo tipo;
   - bloco manual `Importância`/`Prioridade` no markdown (use `infra_meta normalizar`).
2. **Avisos de cobertura (camada 2)**:
   - NFRs de `01-gather/04-rules/` ainda não citados em `04-infrastructure/infrastructure.md`;
   - módulos de `02-architect/` ainda sem subprojeto responsável em `04-infrastructure/subprojetos.json`;
   - infraestrutura alterada ou `escopoMudou: true` ainda pendente de `/aprovar-infra`.
3. **Portão de regressão (camada 3)**:
   - `infra_validate {portao:true}` compara cobertura de módulos e NFRs contra `tmp/04-infrastructure/baseline.json` e falha apenas se a cobertura piorar.
