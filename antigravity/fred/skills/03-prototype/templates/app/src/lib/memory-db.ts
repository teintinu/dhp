/**
 * Store SQLite em memória (`:memory:`) tipado com `arktype` + SQL em template strings (`sql\`...\``)
 * para a fase 03-prototype.
 *
 * - `src/data/schema/*.ts`: define entidades com `arktype` + DDL (`CREATE TABLE`) e DML opcional (`seed`). Sem migrations!
 * - `src/data/queries/*.ts`: define `input` e `output` com `arktype` + SQL `SELECT` em template string (`sql\`...\``).
 * - `src/data/statements/*.ts`: define `input` e `output` com `arktype` + DML (`INSERT`/`UPDATE`/`DELETE`) em template string.
 * - `src/data/scenarios/*.yml`: popula snapshots tipados no `:memory:` (recria o banco do zero a cada cenário/teste).
 * - Sempre efêmero em `:memory:` — nunca grava banco em disco e nunca executa migrations (migrations só em `05-code/`).
 */

import { type } from 'arktype'

export interface ArkSchemaLike<T = unknown> {
  (data: unknown): T | InstanceType<typeof type.errors>
  readonly infer: T
}

export type InferSchema<S extends ArkSchemaLike> = S['infer']

/**
 * Tagged template string para SQL/DML em arquivos TypeScript (`schema/*.ts`, `queries/*.ts`, `statements/*.ts`).
 * Mantém syntax highlighting de SQL no editor e impede interpolação dinâmica de valores (use parâmetros `$nome`).
 */
export function sql(strings: TemplateStringsArray, ...values: never[]): string {
  if (values.length > 0) {
    throw new Error('não interpole valores diretamente em sql`...`; use parâmetros nomeados como $id, $valor')
  }
  return strings.join('').trim()
}

export interface SchemaDefinition<TRow extends ArkSchemaLike = ArkSchemaLike> {
  id: string
  table: string
  schema: TRow
  ddl: string
  dml?: string | string[]
}

export interface QueryDefinition<
  TInput extends ArkSchemaLike = ArkSchemaLike,
  TOutput extends ArkSchemaLike = ArkSchemaLike,
> {
  id: string
  input: TInput
  output: TOutput
  sql: string
}

export interface StatementDefinition<
  TInput extends ArkSchemaLike = ArkSchemaLike,
  TOutput extends ArkSchemaLike = ArkSchemaLike,
> {
  id: string
  input: TInput
  output: TOutput
  sql: string
}

export const defaultStatementOutput = type({
  changes: 'number',
  lastInsertRowid: 'number | bigint',
})

export function defineSchema<TRow extends ArkSchemaLike>(def: SchemaDefinition<TRow>): SchemaDefinition<TRow> {
  return def
}

export function defineQuery<TInput extends ArkSchemaLike, TOutput extends ArkSchemaLike>(
  def: QueryDefinition<TInput, TOutput>,
): QueryDefinition<TInput, TOutput> {
  return def
}

export function defineStatement<TInput extends ArkSchemaLike, TOutput extends ArkSchemaLike>(
  def: StatementDefinition<TInput, TOutput>,
): StatementDefinition<TInput, TOutput> {
  return def
}

export interface MemoryDbLike {
  registerSchema(def: SchemaDefinition): void
  registerQuery(def: QueryDefinition): void
  registerStatement(def: StatementDefinition): void
  loadScenario(tables: Record<string, Record<string, unknown>[]>): void
  runQuery<T = Record<string, unknown>>(id: string, params?: Record<string, unknown>): T[]
  runStatement<T = { changes: number; lastInsertRowid: number | bigint }>(
    id: string,
    params?: Record<string, unknown>,
  ): T
  dumpTables(): Record<string, Record<string, unknown>[]>
  close(): void
}

const MUTATION_OR_DDL_RE = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|ATTACH|PRAGMA)\b/i
const WRITE_DML_RE = /\b(INSERT|UPDATE|DELETE|REPLACE)\b/i
const MIGRATION_DDL_RE = /\b(ALTER\s+TABLE|DROP\s+TABLE|PRAGMA\s+user_version)\b/i
const RETURNING_RE = /\bRETURNING\b/i

function assertValid<T>(validator: ArkSchemaLike<T>, value: unknown, label: string): T {
  const out = validator(value)
  if (out instanceof type.errors) {
    throw new Error(`${label} inválido (arktype): ${out.summary}`)
  }
  return out
}

function normalizeNamedParams(params: Record<string, unknown> = {}): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(params)) {
    const key = k.startsWith('$') || k.startsWith(':') || k.startsWith('@') ? k : `$${k}`
    out[key] = v
  }
  return out
}

export async function createMemoryDb(): Promise<MemoryDbLike> {
  const { Database } = await import('bun:sqlite')
  let db = new Database(':memory:')
  const schemas = new Map<string, SchemaDefinition>()
  const queries = new Map<string, QueryDefinition>()
  const statements = new Map<string, StatementDefinition>()

  function applySchema(def: SchemaDefinition) {
    if (MIGRATION_DDL_RE.test(def.ddl)) {
      throw new Error(`schema \`${def.id}\` não pode conter ALTER/DROP/migrations; migrations existem só na fase 05-code`)
    }
    if (def.ddl.trim()) db.exec(def.ddl)
    const dmls = Array.isArray(def.dml) ? def.dml : def.dml ? [def.dml] : []
    for (const chunk of dmls) {
      if (chunk.trim()) db.exec(chunk)
    }
  }

  function recreate() {
    db.close()
    db = new Database(':memory:')
    for (const def of schemas.values()) applySchema(def)
  }

  return {
    registerSchema(def: SchemaDefinition) {
      schemas.set(def.table, def)
      applySchema(def)
    },

    registerQuery(def: QueryDefinition) {
      if (MUTATION_OR_DDL_RE.test(def.sql)) {
        throw new Error(`query \`${def.id}\` contém escrita/DDL; queries só podem ler (SELECT)`)
      }
      queries.set(def.id, def)
    },

    registerStatement(def: StatementDefinition) {
      if (MIGRATION_DDL_RE.test(def.sql)) {
        throw new Error(`statement \`${def.id}\` não pode conter ALTER/DROP/migrations; migrations só em 05-code`)
      }
      if (!WRITE_DML_RE.test(def.sql)) {
        throw new Error(`statement \`${def.id}\` precisa conter DML (INSERT, UPDATE ou DELETE)`)
      }
      statements.set(def.id, def)
    },

    loadScenario(tables: Record<string, Record<string, unknown>[]>) {
      recreate()
      const tx = db.transaction((entries: [string, Record<string, unknown>[]][]) => {
        for (const [table, rows] of entries) {
          if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table)) {
            throw new Error(`nome de tabela inválido no cenário: ${table}`)
          }
          const schemaDef = schemas.get(table)
          for (const rawRow of rows ?? []) {
            const row = (schemaDef ? assertValid(schemaDef.schema, rawRow, `cenário.${table}`) : rawRow) as Record<
              string,
              unknown
            >
            const cols = Object.keys(row)
            if (!cols.length) continue
            for (const c of cols) {
              if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(c)) throw new Error(`coluna inválida no cenário: ${c}`)
            }
            const colSql = cols.map((c) => `"${c}"`).join(', ')
            const placeholders = cols.map((_, idx) => `?${idx + 1}`).join(', ')
            const values = cols.map((c) => row[c] as never)
            db.query(`INSERT INTO "${table}" (${colSql}) VALUES (${placeholders})`).run(...values)
          }
        }
      })
      tx(Object.entries(tables ?? {}))
    },

    runQuery<T = Record<string, unknown>>(id: string, rawParams: Record<string, unknown> = {}): T[] {
      const def = queries.get(id)
      if (!def) throw new Error(`query não registrada: ${id}`)
      const validInput = assertValid(def.input, rawParams, `query.${id}.input`) as Record<string, unknown>
      const rows = db.query(def.sql).all(normalizeNamedParams(validInput) as never)
      return rows.map((row, idx) => assertValid(def.output, row, `query.${id}.output[${idx}]`) as T)
    },

    runStatement<T = { changes: number; lastInsertRowid: number | bigint }>(
      id: string,
      rawParams: Record<string, unknown> = {},
    ): T {
      const def = statements.get(id)
      if (!def) throw new Error(`statement não registrado: ${id}`)
      const validInput = assertValid(def.input, rawParams, `statement.${id}.input`) as Record<string, unknown>
      const bound = normalizeNamedParams(validInput) as never
      const rawOut = RETURNING_RE.test(def.sql)
        ? db.query(def.sql).get(bound)
        : (() => {
            const r = db.query(def.sql).run(bound)
            return { changes: r.changes, lastInsertRowid: r.lastInsertRowid }
          })()
      return assertValid(def.output, rawOut, `statement.${id}.output`) as T
    },

    dumpTables(): Record<string, Record<string, unknown>[]> {
      const rows = db
        .query(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
        .all() as { name: string }[]
      const out: Record<string, Record<string, unknown>[]> = {}
      for (const { name } of rows) {
        out[name] = db.query(`SELECT * FROM "${name}"`).all() as Record<string, unknown>[]
      }
      return out
    },

    close() {
      db.close()
    },
  }
}
