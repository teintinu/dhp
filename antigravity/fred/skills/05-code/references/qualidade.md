# Qualidade, Rastreabilidade e Portão na fase 05-code

> rastreabilidade derivada (`05-code → 03-prototype → 02-architect → 01-gather`), nunca tabela manual.

## Validação em 3 camadas

1. **Erros (bloqueantes)**:
   - ausência de `04-infrastructure/infrastructure.md` ou decisões obrigatórias em branco (`definir`);
   - ausência/invalidez de `05-code/VERSION` ou divergência de versão entre projetos/packages (`package.json`, `Cargo.toml`, `pyproject.toml`, `pubspec.yaml`, `build.gradle(.kts)`, `subprojetos.json`);
   - referência `@arch` / `@gather` / `@proto` para artefato inexistente em `01-gather/`, `02-architect/` ou `03-prototype/` (agregada por causa raiz);
   - violação de CQRS: arquivo marcado como `@query` executando escrita, ou `@statement` sem escrita correspondente;
   - clone/duplicata de implementação no mesmo módulo citando `arquivo:linha` e o irmão;
   - sobreposição de arquivos entre tarefas da mesma onda paralela na sprint ativa.
2. **Avisos (cobertura)**:
   - artefatos de `02-architect/` e cenários/telas de `03-prototype/` ainda sem cobertura em `05-code/` (ou exclusão justificada), agrupados por módulo/tipo com porcentagem.
3. **Portão (`/portao`)**:
   - compara cobertura atual contra `tmp/05-code/baseline.json` e falha apenas se a cobertura piorar.
