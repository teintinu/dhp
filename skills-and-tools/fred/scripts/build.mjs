#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const fredSrc = path.resolve(scriptDir, '..')
const skillsRoot = path.resolve(fredSrc, '..')
const repo = path.resolve(skillsRoot, '..')
const dshTarget = path.join(repo, 'plugins', 'fred')
const agyTarget = path.join(repo, 'antigravity', 'fred')
const dist = path.join(fredSrc, 'dist')

const PHASES = ['01-gather', '02-architect', '03-prototype', '04-infrastructure', '05-code']
const args = new Set(process.argv.slice(2))
const check = args.has('--check')
const makeDist = args.has('--dist')

const FRED_PKG = JSON.parse(readFileSync(path.join(fredSrc, 'package.json'), 'utf8'))

const DSH_INDEX = `// Gerado por skills-and-tools/fred/scripts/build.mjs; não edite à mão.
import * as gatherEngine from './lib/01-gather.js'
import * as archEngine from './lib/02-architect.js'
import * as protoEngine from './lib/03-prototype.js'
import * as infraEngine from './lib/04-infrastructure.js'
import * as codeEngine from './lib/05-code.js'
import { applyFred, inject, name } from './lib/pipeline.js'

export { inject, name }

export function apply(ctx, config = {}) {
  return applyFred(ctx, {
    config,
    engines: {
      '01-gather': gatherEngine,
      '02-architect': archEngine,
      '03-prototype': protoEngine,
      '04-infrastructure': infraEngine,
      '05-code': codeEngine,
    },
    skillFiles: {
      '01-gather': new URL('./skills/01-gather/SKILL.md', import.meta.url),
      '02-architect': new URL('./skills/02-architect/SKILL.md', import.meta.url),
      '03-prototype': new URL('./skills/03-prototype/SKILL.md', import.meta.url),
      '04-infrastructure': new URL('./skills/04-infrastructure/SKILL.md', import.meta.url),
      '05-code': new URL('./skills/05-code/SKILL.md', import.meta.url),
    },
  })
}
`

const AGY_PKG = `${JSON.stringify({
  name: 'fred-antigravity',
  version: FRED_PKG.version,
  private: true,
  type: 'module',
  description: 'Runtime ESM gerado para o plugin Antigravity Fred.',
}, null, 2)}\n`

const AGY_MCP = `#!/usr/bin/env node
// Gerado por skills-and-tools/fred/scripts/build.mjs; não edite à mão.
import { createInterface } from 'node:readline'
import * as gatherEngine from '../lib/01-gather.js'
import * as archEngine from '../lib/02-architect.js'
import * as protoEngine from '../lib/03-prototype.js'
import * as infraEngine from '../lib/04-infrastructure.js'
import * as codeEngine from '../lib/05-code.js'
import { applyFred } from '../lib/pipeline.js'

const rootAt = process.argv.indexOf('--root')
const root = rootAt >= 0 ? process.argv[rootAt + 1] : process.cwd()

const tools = new Map()
const ctx = {
  workingDirectory: { get: () => root },
  tools: { register: (tool) => tools.set(tool.name, tool) },
  skills: { register: () => {} },
  logger: { warn: () => {} },
}

applyFred(ctx, {
  engines: {
    '01-gather': gatherEngine,
    '02-architect': archEngine,
    '03-prototype': protoEngine,
    '04-infrastructure': infraEngine,
    '05-code': codeEngine,
  },
  skillFiles: {
    '01-gather': new URL('../skills/01-gather/SKILL.md', import.meta.url),
    '02-architect': new URL('../skills/02-architect/SKILL.md', import.meta.url),
    '03-prototype': new URL('../skills/03-prototype/SKILL.md', import.meta.url),
    '04-infrastructure': new URL('../skills/04-infrastructure/SKILL.md', import.meta.url),
    '05-code': new URL('../skills/05-code/SKILL.md', import.meta.url),
  },
})

function send(message) { process.stdout.write(\`\${JSON.stringify(message)}\\n\`) }
function result(id, value) { send({ jsonrpc: '2.0', id, result: value }) }
function failure(id, code, message) { send({ jsonrpc: '2.0', id, error: { code, message } }) }

const input = createInterface({ input: process.stdin, crlfDelay: Infinity })
input.on('line', async (line) => {
  if (!line.trim()) return
  let request
  try { request = JSON.parse(line) } catch { failure(null, -32700, 'JSON inválido'); return }
  if (request.id === undefined) return
  try {
    if (request.method === 'initialize') {
      result(request.id, { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'fred', version: '${FRED_PKG.version}' } })
      return
    }
    if (request.method === 'ping') { result(request.id, {}); return }
    if (request.method === 'tools/list') {
      result(request.id, { tools: [...tools.values()].map((t) => ({ name: t.name, description: t.description, inputSchema: t.parameters })) })
      return
    }
    if (request.method === 'tools/call') {
      const name = request.params?.name
      const args = request.params?.arguments ?? {}
      const tool = tools.get(name)
      if (!tool) { failure(request.id, -32602, \`ferramenta não encontrada: \${name}\`); return }
      try {
        const output = await tool.execute(args.raiz ? args : { ...args, raiz: root }, {})
        result(request.id, { content: [{ type: 'text', text: String(output) }], isError: false })
      } catch (error) {
        result(request.id, { content: [{ type: 'text', text: String(error.message) }], isError: true })
      }
      return
    }
    failure(request.id, -32601, \`método não suportado: \${request.method}\`)
  } catch (error) {
    failure(request.id, -32603, String(error.message))
  }
})
`

function collect(dir, base = dir, out = new Map()) {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.vite', '.git'].includes(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) collect(full, base, out)
    else if (entry.isFile()) out.set(path.relative(base, full).split(path.sep).join('/'), readFileSync(full))
  }
  return out
}

const expected = new Map()
const pipelineBytes = readFileSync(path.join(fredSrc, 'lib', 'pipeline.js'))

// DSH unified bundle: plugins/fred/
expected.set(path.join(dshTarget, 'index.js'), DSH_INDEX)
expected.set(path.join(dshTarget, 'lib', 'pipeline.js'), pipelineBytes)

// Antigravity unified plugin: antigravity/fred/
expected.set(path.join(agyTarget, 'package.json'), AGY_PKG)
expected.set(path.join(agyTarget, 'bin', 'mcp.js'), AGY_MCP)
expected.set(path.join(agyTarget, 'lib', 'pipeline.js'), pipelineBytes)

for (const phase of PHASES) {
  const phaseSrc = path.join(skillsRoot, phase)
  const engineBytes = readFileSync(path.join(phaseSrc, 'lib', 'engine.js'))
  const skillBytes = readFileSync(path.join(phaseSrc, 'SKILL.md'))
  const refs = collect(path.join(phaseSrc, 'references'))
  const tpls = collect(path.join(phaseSrc, 'templates'))

  for (const rootTarget of [dshTarget, agyTarget]) {
    expected.set(path.join(rootTarget, 'lib', `${phase}.js`), engineBytes)
    expected.set(path.join(rootTarget, 'skills', phase, 'SKILL.md'), skillBytes)
    for (const [rel, bytes] of refs) expected.set(path.join(rootTarget, 'skills', phase, 'references', rel), bytes)
    for (const [rel, bytes] of tpls) expected.set(path.join(rootTarget, 'skills', phase, 'templates', rel), bytes)
  }
}

function same(a, b) {
  if (a === null || b === null) return a === b
  return Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0
}

function generatedIn(dir, prefixes) {
  const out = []
  const visit = (cur) => {
    if (!existsSync(cur)) return
    for (const entry of readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, entry.name)
      if (entry.isDirectory()) visit(full)
      else if (entry.isFile()) {
        const rel = path.relative(dir, full).split(path.sep).join('/')
        if (prefixes.some((p) => rel === p || rel.startsWith(p))) out.push(rel)
      }
    }
  }
  visit(dir)
  return out
}

function hash(file) { return createHash('sha256').update(readFileSync(file)).digest('hex') }

async function buildDist() {
  rmSync(dist, { recursive: true, force: true })
  mkdirSync(dist, { recursive: true })
  cpSync(agyTarget, path.join(dist, 'antigravity-fred'), { recursive: true })
  const { createToolset } = await import(pathToFileURL(path.join(fredSrc, 'lib', 'toolset.js')).href)
  const tools = createToolset({ cwd: fredSrc }).list()
  writeFileSync(path.join(dist, 'tools.json'), `${JSON.stringify(tools, null, 2)}\n`)
  writeFileSync(path.join(dist, 'manifest.json'), `${JSON.stringify({
    name: FRED_PKG.name,
    version: FRED_PKG.version,
    phases: PHASES,
    toolCount: tools.length,
    commit: process.env.GITHUB_SHA || null,
  }, null, 2)}\n`)
}

if (check) {
  const errors = []
  for (const [file, contents] of [...expected].sort(([a], [b]) => a.localeCompare(b))) {
    let actual = null
    try { actual = readFileSync(file) } catch {}
    if (!same(actual, contents)) errors.push(path.relative(repo, file).split(path.sep).join('/'))
  }
  for (const [rootTarget, prefixes] of [
    [dshTarget, ['index.js', 'lib/', 'skills/']],
    [agyTarget, ['package.json', 'bin/mcp.js', 'lib/', 'skills/']],
  ]) {
    const wanted = new Set([...expected.keys()].filter((f) => f.startsWith(rootTarget + path.sep)).map((f) => path.relative(rootTarget, f).split(path.sep).join('/')))
    for (const rel of generatedIn(rootTarget, prefixes)) {
      if (!wanted.has(rel)) errors.push(`${path.relative(repo, path.join(rootTarget, rel)).split(path.sep).join('/')} (sobra)`)
    }
  }
  if (errors.length) {
    console.error(`cópias geradas do Fred fora de sincronia:\n- ${errors.join('\n- ')}`)
    process.exit(1)
  }
  console.log('ok: plugins/fred e antigravity/fred sincronizados com skills-and-tools/')
} else {
  for (const [file, contents] of expected) {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, contents)
  }
  // Limpa arquivos gerados obsoletos (ex.: 04-code removido após split 04-infrastructure + 05-code)
  for (const [rootTarget, prefixes] of [
    [dshTarget, ['index.js', 'lib/', 'skills/']],
    [agyTarget, ['package.json', 'bin/mcp.js', 'lib/', 'skills/']],
  ]) {
    const wanted = new Set([...expected.keys()].filter((f) => f.startsWith(rootTarget + path.sep)).map((f) => path.relative(rootTarget, f).split(path.sep).join('/')))
    for (const rel of generatedIn(rootTarget, prefixes)) {
      if (!wanted.has(rel)) rmSync(path.join(rootTarget, rel), { force: true })
    }
  }
  if (makeDist) await buildDist()
  console.log('ok: plugins/fred e antigravity/fred gerados')
}
