<!-- gerado por proto_ajuda; não edite à mão -->
# 03-prototype

> protótipo único Vite + TypeScript + Bun com SQLite :memory:, arktype, simulador BPM e Gherkin + bun:test.
- Leia 01-gather/ e 02-architect/ só para consultar; escreva apenas em 03-prototype/ e tmp/03-prototype/.
- Todo artefato de 02-architect/ deve ser coberto em 03-prototype/ com rastreabilidade explícita.
- Sem arquivos `.sql`: `types/*.ts` usa `arktype` + `parse`/`format`/`convert`; `schema/*.ts` usa `arktype` + DDL/DML; `queries/*.ts` e `statements/*.ts` declaram `input`/`output` + SQL em template string (`sql\`...\``).
- Sem migrations aqui nem na fase 02 (migrations só em `05-code/`); cenários (`scenarios/*.yml`) recarregam o SQLite `:memory:` do zero.
- Cliques na UI acionam processos BPM simulados (`src/lib/bpm.ts`) que executam statements DML e expõem variáveis no Inspetor BPM.
- Testes `.feature` (Gherkin) + `bun:test` validam regras, critérios, permissões e processos (nunca software de produção).
- Apenas estado consolidado (sem histórico/changelog nos arquivos) e zero índices/contadores versionados.
- `!!`, `@@` e `##` são marcas inline após texto na mesma linha; cumpra e conclua com /concluir-marca.
- Estado operacional em `tmp/03-prototype/`; revisão incremental por hash sem tocar documentos.
- Leitura: /status /pendentes /listar /buscar /abrir /origem /validar /portao /grafo /referencias /marcas /todo /diff.
- Revisão/escrita: /revisar /revisar-tudo /diff-revisao /concluir-revisao /semear /escrever /patch /aprovar /config /exportar /ajuda.
- Nunca execute git add, git commit, git push ou git tag sem autorização explícita.
