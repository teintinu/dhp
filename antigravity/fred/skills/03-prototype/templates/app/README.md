# __PROJECT__ · 03-prototype

> protótipo navegável Vite + TypeScript + Bun com **SQLite `:memory:`**, **`arktype` + SQL em template strings**, **Simulador/Inspetor de Processos BPM** e testes **Gherkin + `bun:test`**.

```bash
bun install
bun run dev
bun test
```

- A barra superior permite selecionar protótipo (tela/relatório), variante, persona/role, cenário (que recarrega o SQLite `:memory:` do zero), testcase (Gherkin/`bun:test`), tamanho de tela e abrir o **Inspetor de Processos BPM**.
- `src/data/types/*.ts` define tipos de domínio com `arktype` + `parse`/`format`/`convert`.
- `src/data/schema/*.ts` define entidades com `arktype` + DDL/DML SQLite `:memory:` (sem arquivos `.sql` e sem migrations).
- `src/data/queries/*.ts` define `input`/`output` em `arktype` + consultas `SELECT` em template string (`sql\`...\``).
- `src/data/statements/*.ts` define `input`/`output` em `arktype` + ações de escrita DML (`INSERT`/`UPDATE`/`DELETE`) em template string.
