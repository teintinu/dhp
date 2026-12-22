# Estrutura da fase 03-prototype

> layout do app único Vite + TypeScript + Bun em `03-prototype/`, contratos tipados em TypeScript com `arktype` + SQL em template strings e rastreabilidade com `02-architect/` e `01-gather/`.

## Pasta raiz `03-prototype/`

```text
03-prototype/
  AGENTS.md                 # gerado por proto_ajuda {gravar:true} (<= 20 linhas)
  TODO.md                   # texto livre e opcional
  package.json              # Vite + React + TypeScript + Bun + arktype (bun run dev / bun test)
  vite.config.ts            # servidor de desenvolvimento + API fake local carregando TS no SQLite :memory:
  prototyping.config.json   # viewport, protótipo/variante, role, cenário, testcase, aprovações
  src/
    App.tsx                 # barra superior + palco da tela inicial + Inspetor BPM
    lib/domain-types.ts     # defineDomainType (arktype + parse, format, convert, options)
    lib/memory-db.ts        # store SQLite :memory: (bun:sqlite) + sql`...`, defineSchema, defineQuery, defineStatement
    lib/bpm.ts              # motor BPM simulado em memória conectado a queries e statements tipados
    views/
      HomeScreen.tsx        # tela inicial navegável
      BpmInspector.tsx      # inspetor de processos, variáveis e eventos fake
      SpecPane.tsx          # visualização de Gherkin, testes e YAML
    data/                   # sem manifest.json nem índices/contadores versionados (derivado via /api/manifest e tmp/03-prototype/manifest.json)
      types/<id>.ts         # arktype + parse/format/convert (de 02-architect/*/types/)
      schema/<id>.ts        # arktype + DDL/DML SQLite :memory: (de 02-architect/*/entities/, sem migrations)
      queries/<id>.ts       # input/output em arktype + SELECT em sql`...` (de 02-architect/*/queries/)
      statements/<id>.ts    # input/output em arktype + DML em sql`...` (de 02-architect/*/statements/)
      roles/<id>.yml        # papéis e permissões ligadas/desligadas (de 02-architect/*/roles/)
      scenarios/<id>.yml    # snapshot de dados fake validado por arktype e carregado no :memory:
      processes/<id>.yml    # definição BPM fake (passos, variáveis tipadas, eventos)
      screens/<id>.tsx      # telas e variantes (`<id>.tsx` ou `<id>--<variante>.tsx`) — sem SQL inline
      reports/<id>.tsx      # relatórios navegáveis alimentados por queries/*.ts — sem SQL inline
      components/<id>.tsx   # widgets/componentes reutilizáveis (de 02-architect/*/widgets/)
      features/<id>.feature # cenários Gherkin (regras de negócio, critérios, permissões)
      tests/<id>.test.ts    # testes bun:test sobre regras, cenários e motor BPM fake
```

## Contratos TypeScript + `arktype` + SQL em template strings

Não crie arquivos `.sql` nem migrations na fase `03-prototype` (migrations existem **somente na fase `05-code`**). O banco `:memory:` é recriado do zero a cada cenário/teste.

### `src/data/types/<id>.ts` (`arktype` + `parse` / `format` / `convert`)

Espelha `02-architect/<módulo>/types/<id>.md` (incluindo `## regras`, `## formatação`, `## parse` e `## opções`). Reutilizado em `schema/*.ts`, `queries/*.ts`, `statements/*.ts`, telas e testes:

```ts
// @arch valor-monetario
import { type } from 'arktype'
import { defineDomainType } from '../../lib/domain-types'

export const ValorMonetario = defineDomainType({
  id: 'valor-monetario',
  schema: type('number >= 0'),
  parse: (raw: string | number) =>
    typeof raw === 'number' ? raw : Number(raw.replace(/[^\d,.-]/g, '').replace(',', '.')),
  format: (value: number, locale = 'pt-BR') =>
    new Intl.NumberFormat(locale, { style: 'currency', currency: 'BRL' }).format(value),
})

export default ValorMonetario
```

### `src/data/schema/<id>.ts` (`arktype` + DDL/DML)

```ts
// @arch pedido
import { type } from 'arktype'
import { defineSchema, sql } from '../../lib/memory-db'

export const PedidoRow = type({
  id: 'string > 0',
  valor: 'number > 0',
  status: "'rascunho' | 'confirmado' | 'cancelado'",
})

export default defineSchema({
  id: 'pedido',
  table: 'pedido',
  schema: PedidoRow,
  ddl: sql`
    CREATE TABLE pedido (
      id TEXT PRIMARY KEY,
      valor REAL NOT NULL,
      status TEXT NOT NULL
    )
  `,
  // dml opcional para seed base (cenários específicos ficam em scenarios/*.yml)
  dml: sql`
    INSERT INTO pedido (id, valor, status) VALUES ('seed-1', 100, 'rascunho')
  `,
})
```

### `src/data/queries/<id>.ts` (`input` / `output` + `SELECT`)

```ts
// @arch listar-pedidos pedido
import { type } from 'arktype'
import { defineQuery, sql } from '../../lib/memory-db'

export default defineQuery({
  id: 'listar-pedidos',
  input: type({ 'status?': 'string' }),
  output: type({ id: 'string', valor: 'number', status: 'string' }),
  sql: sql`
    SELECT id, valor, status
    FROM pedido
    WHERE ($status IS NULL OR status = $status)
    ORDER BY id
  `,
})
```

### `src/data/statements/<id>.ts` (`input` / `output` + DML)

```ts
// @arch abrir-pedido pedido
// @gather criar-pedido
import { type } from 'arktype'
import { defineStatement, sql } from '../../lib/memory-db'

export default defineStatement({
  id: 'abrir-pedido',
  input: type({ id: 'string > 0', valor: 'number > 0' }),
  output: type({ id: 'string', valor: 'number', status: 'string' }),
  sql: sql`
    INSERT INTO pedido (id, valor, status)
    VALUES ($id, $valor, 'rascunho')
    RETURNING id, valor, status
  `,
})
```

## Rastreabilidade obrigatória

Todo artefato declara as origens de `02-architect/` e (quando aplicável) de `01-gather/` em metadados estruturados:
- Em TypeScript (`types`, `schema`, `queries`, `statements`, `screens`, `reports`, `components`, `tests`): comentários `// @arch <ids de 02-architect>`, `// @gather <ids de 01-gather>` e (em telas/relatórios) `// @roles <papeis>`.
- Em YAML (`roles`, `scenarios`, `processes`): chaves `origem02`, `origem01`, `entidade`, `papeis`, `features`.
- Em Gherkin (`.feature`): tags `@arch:<id>` e `@gather:<id>` acima de `Feature:` ou `Scenario:`.

## Regra de completude

Tudo o que foi modelado em `02-architect/` entra na cobertura de `03-prototype/`:
- cada `type` gera um `types/<id>.ts` (`arktype` + `parse`/`format`/`convert`);
- cada `entity` gera um `schema/<id>.ts` (`arktype` + DDL/DML);
- cada `query` gera uma `queries/<id>.ts` (`input`/`output` + `SELECT`);
- cada `statement` gera uma `statements/<id>.ts` (`input`/`output` + DML);
- cada `ui` gera ao menos uma `screen` ou `report`;
- cada `widget` gera um `component`;
- cada `role` gera um `role` em `src/data/roles/`;
- cada `process` gera uma definição BPM em `src/data/processes/`;
- cada `event` é referenciado nos processos, telas, cenários ou testes.
