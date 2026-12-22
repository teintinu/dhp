import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin, type ViteDevServer } from 'vite'
import { parse as parseYaml } from 'yaml'
import {
  createMemoryDb,
  type MemoryDbLike,
  type QueryDefinition,
  type SchemaDefinition,
  type StatementDefinition,
} from './src/lib/memory-db'

function prototypeFakeApi(): Plugin {
  const root = __dirname
  const configFile = path.join(root, 'prototyping.config.json')
  const dataDir = path.join(root, 'src', 'data')
  let dbPromise: Promise<MemoryDbLike | null> | null = null

  const listIds = (folder: string) => {
    const dir = path.join(dataDir, folder)
    if (!existsSync(dir)) return []
    return readdirSync(dir)
      .filter((f) => /\.(ya?ml|tsx?|feature)$/.test(f))
      .map((f) => f.replace(/\.(ya?ml|tsx?|feature)$/, ''))
      .sort()
  }

  const readYaml = (folder: string, id: string) => {
    for (const ext of ['yml', 'yaml']) {
      const file = path.join(dataDir, folder, `${id}.${ext}`)
      if (existsSync(file)) return parseYaml(readFileSync(file, 'utf8'))
    }
    return null
  }

  const listTsFiles = (folder: string): string[] => {
    const dir = path.join(dataDir, folder)
    if (!existsSync(dir)) return []
    return readdirSync(dir)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .sort()
      .map((f) => path.join(dir, f))
  }

  async function loadTypedModules<T>(server: ViteDevServer, folder: string): Promise<T[]> {
    const out: T[] = []
    for (const file of listTsFiles(folder)) {
      const mod = await server.ssrLoadModule(file)
      const def = mod.default ?? Object.values(mod).find((v) => v && typeof v === 'object' && 'id' in v)
      if (def) out.push(def as T)
    }
    return out
  }

  async function getDb(server: ViteDevServer): Promise<MemoryDbLike | null> {
    if (!dbPromise) {
      dbPromise = createMemoryDb()
        .then(async (db) => {
          for (const schema of await loadTypedModules<SchemaDefinition>(server, 'schema')) {
            db.registerSchema(schema)
          }
          for (const query of await loadTypedModules<QueryDefinition>(server, 'queries')) {
            db.registerQuery(query)
          }
          for (const stmt of await loadTypedModules<StatementDefinition>(server, 'statements')) {
            db.registerStatement(stmt)
          }
          return db
        })
        .catch(() => null)
    }
    return dbPromise
  }

  const readConfig = () => JSON.parse(readFileSync(configFile, 'utf8'))

  return {
    name: 'fred-prototype-fake-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url || '/', 'http://localhost')
        const json = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(body))
        }
        const readBody = async () => {
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(Buffer.from(chunk))
          return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}
        }

        if (url.pathname === '/api/config' && req.method === 'GET') return json(200, readConfig())
        if (url.pathname === '/api/config' && req.method === 'POST') {
          const patch = await readBody()
          const nextCfg = { ...readConfig(), ...patch }
          writeFileSync(configFile, `${JSON.stringify(nextCfg, null, 2)}\n`, 'utf8')
          return json(200, nextCfg)
        }
        if (url.pathname === '/api/approve' && req.method === 'POST') {
          const { id, approved } = await readBody()
          const cfg = readConfig()
          cfg.approved = cfg.approved ?? {}
          if (approved) cfg.approved[id] = true
          else delete cfg.approved[id]
          writeFileSync(configFile, `${JSON.stringify(cfg, null, 2)}\n`, 'utf8')
          return json(200, cfg)
        }
        if (url.pathname === '/api/manifest' && req.method === 'GET') {
          return json(200, {
            types: listIds('types'),
            schema: listIds('schema'),
            queries: listIds('queries'),
            statements: listIds('statements'),
            roles: listIds('roles'),
            scenarios: listIds('scenarios'),
            processes: listIds('processes'),
            screens: listIds('screens'),
            reports: listIds('reports'),
            components: listIds('components'),
            features: listIds('features'),
            tests: listIds('tests'),
          })
        }
        if (url.pathname === '/api/roles') return json(200, listIds('roles'))
        if (url.pathname.startsWith('/api/roles/')) {
          const id = decodeURIComponent(url.pathname.slice('/api/roles/'.length))
          const data = readYaml('roles', id)
          return data ? json(200, data) : json(404, { erro: 'role não encontrada' })
        }
        if (url.pathname === '/api/scenarios') return json(200, listIds('scenarios'))
        if (url.pathname.startsWith('/api/scenarios/')) {
          const tail = decodeURIComponent(url.pathname.slice('/api/scenarios/'.length))
          const isLoad = tail.endsWith('/load')
          const id = isLoad ? tail.slice(0, -'/load'.length) : tail
          const data = readYaml('scenarios', id) as { tabelas?: Record<string, Record<string, unknown>[]> } | null
          if (!data) return json(404, { erro: 'cenário não encontrado' })
          if (isLoad && req.method === 'POST') {
            const db = await getDb(server)
            if (db && data.tabelas) db.loadScenario(data.tabelas)
            return json(200, { carregado: id, sqliteAtivo: Boolean(db), tabelas: db ? db.dumpTables() : data.tabelas ?? {} })
          }
          return json(200, data)
        }
        if (url.pathname === '/api/processes') {
          const items = listIds('processes').map((id) => readYaml('processes', id)).filter(Boolean)
          return json(200, items)
        }
        if (url.pathname === '/api/queries') return json(200, listIds('queries'))
        if (url.pathname.startsWith('/api/queries/') && req.method === 'POST') {
          const id = decodeURIComponent(url.pathname.slice('/api/queries/'.length))
          const db = await getDb(server)
          if (!db) return json(501, { erro: 'Execute com `bun run dev` para ativar bun:sqlite em memória' })
          try {
            const params = await readBody()
            return json(200, { query: id, rows: db.runQuery(id, params) })
          } catch (error) {
            return json(400, { erro: error instanceof Error ? error.message : String(error) })
          }
        }
        if (url.pathname === '/api/statements') return json(200, listIds('statements'))
        if (url.pathname.startsWith('/api/statements/') && req.method === 'POST') {
          const id = decodeURIComponent(url.pathname.slice('/api/statements/'.length))
          const db = await getDb(server)
          if (!db) return json(501, { erro: 'Execute com `bun run dev` para ativar bun:sqlite em memória' })
          try {
            const params = await readBody()
            return json(200, { statement: id, resultado: db.runStatement(id, params) })
          } catch (error) {
            return json(400, { erro: error instanceof Error ? error.message : String(error) })
          }
        }
        if (url.pathname === '/api/db/tables' && req.method === 'GET') {
          const db = await getDb(server)
          return json(200, { sqliteAtivo: Boolean(db), tabelas: db ? db.dumpTables() : {} })
        }
        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), prototypeFakeApi()],
})
