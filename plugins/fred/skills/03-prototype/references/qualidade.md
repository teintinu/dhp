# Qualidade, Validação e Revisão na fase 03-prototype

> três camadas de validação, revisão incremental por hash, marcas inline e portão de cobertura.

## Validação em 3 camadas

1. **Erros (bloqueantes)**:
   - referência quebrada a artefato inexistente em `02-architect/` ou `01-gather/` (agregada por causa raiz);
   - dado fake em `scenarios/*.yml` citando campo inexistente na entidade de `02-architect/` sem declarar `simulacao: true`;
   - órfãos: tela/relatório sem papel (`@roles`), processo sem gatilho, componente sem uso em nenhuma tela/relatório;
   - clone/duplicata de tela, relatório, componente ou processo com mesmo resumo/estrutura citando `arquivo:linha` e o irmão;
   - arquivos `.sql` soltos ou pastas/comandos de migration (`migrations/`, `ALTER TABLE`, `DROP TABLE`, `PRAGMA user_version`) — migrations só pertencem à fase `04-code/`;
   - violação de contrato TS + `arktype` + CQRS: `types/*.ts` sem `arktype` ou sem `defineDomainType`/`schema`; `schema/*.ts` sem `arktype` ou sem DDL/DML; `queries/*.ts` sem `input`/`output` explícitos ou contendo DML/DDL; `statements/*.ts` sem `input`/`output` explícitos ou sem DML (`INSERT`/`UPDATE`/`DELETE`); SQL inline dentro de `.tsx`;
   - vazamento de implementação de produção (banco persistido em disco, drivers `pg`/`mysql2`/`prisma`, chamadas HTTP externas reais, segredos) sem allowlist `@@`.
2. **Avisos (cobertura)**:
   - artefatos de `02-architect/` sem cobertura em `03-prototype/`, agrupados por módulo/tipo em porcentagem;
   - regras (`04-rules/`) e critérios (`03-criteria/`) sem cenário Gherkin ou teste correspondente.
3. **Portão (`/portao`)**:
   - compara cobertura atual contra `tmp/03-prototype/baseline.json` e falha apenas se a cobertura piorar.

## Marcas inline e revisão incremental

- `!!`, `@@` e `##` só funcionam **depois de texto na mesma linha**; `/concluir-marca` remove apenas o marcador e o comentário preservando o texto anterior.
- `/revisar-tudo` grava hashes em `tmp/03-prototype/revisao.json` sem tocar nenhum arquivo; `/diff-revisao` mostra só os alterados; `/concluir-revisao` fecha o journal.
- `/revisar` usa paginação explícita (total, exibidos, cursor, aviso) e cursor estável `arquivo:linha`.
