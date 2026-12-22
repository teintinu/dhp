#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const source = path.resolve(scriptDir, '..')
const repo = path.resolve(source, '../..')
const dist = path.join(source, 'dist')
const fredPlugin = path.join(repo, 'plugins', 'fred')
const fredAgy = path.join(repo, 'antigravity', 'fred')
const args = new Set(process.argv.slice(2))
const check = args.has('--check')
const makeDist = args.has('--dist')

function collect(dir, base = dir, out = new Map()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git'].includes(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) collect(full, base, out)
    else if (entry.isFile()) out.set(path.relative(base, full).split(path.sep).join('/'), readFileSync(full))
  }
  return out
}

function buildExpected() {
  const expected = new Map()
  const targets = []
  if (existsSync(fredPlugin)) {
    targets.push({ skillBase: path.join(fredPlugin, 'skills', '04-infrastructure'), engineFile: path.join(fredPlugin, 'lib', '04-infrastructure.js') })
  }
  if (existsSync(fredAgy)) {
    targets.push({ skillBase: path.join(fredAgy, 'skills', '04-infrastructure'), engineFile: path.join(fredAgy, 'lib', '04-infrastructure.js') })
  }
  const engineBytes = readFileSync(path.join(source, 'lib', 'engine.js'))
  const skillBytes = readFileSync(path.join(source, 'SKILL.md'))
  const refs = collect(path.join(source, 'references'))
  const tpls = collect(path.join(source, 'templates'))
  for (const t of targets) {
    expected.set(t.engineFile, engineBytes)
    expected.set(path.join(t.skillBase, 'SKILL.md'), skillBytes)
    for (const [rel, bytes] of refs) expected.set(path.join(t.skillBase, 'references', rel), bytes)
    for (const [rel, bytes] of tpls) expected.set(path.join(t.skillBase, 'templates', rel), bytes)
  }
  return expected
}

function same(a, b) {
  if (a === null || b === null) return a === b
  return Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0
}

function hash(file) { return createHash('sha256').update(readFileSync(file)).digest('hex') }

async function buildDist() {
  rmSync(dist, { recursive: true, force: true })
  mkdirSync(dist, { recursive: true })
  for (const name of ['SKILL.md', 'README.md', 'package.json']) cpSync(path.join(source, name), path.join(dist, name))
  for (const name of ['lib', 'bin', 'references', 'templates']) cpSync(path.join(source, name), path.join(dist, name), { recursive: true })
  const { createToolset } = await import(pathToFileURL(path.join(source, 'lib', 'toolset.js')).href)
  const tools = createToolset({ cwd: source }).list()
  writeFileSync(path.join(dist, 'tools.json'), `${JSON.stringify(tools, null, 2)}\n`)
  const files = {}
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) visit(full)
      else if (entry.isFile() && !full.endsWith('manifest.json')) files[path.relative(dist, full).split(path.sep).join('/')] = hash(full)
    }
  }
  visit(dist)
  const pkg = JSON.parse(readFileSync(path.join(source, 'package.json'), 'utf8'))
  writeFileSync(path.join(dist, 'manifest.json'), `${JSON.stringify({
    name: pkg.name,
    version: pkg.version,
    skill: 'SKILL.md',
    tools: 'tools.json',
    toolCount: tools.length,
    commit: process.env.GITHUB_SHA || null,
    files,
  }, null, 2)}\n`)
}

const expected = buildExpected()
if (check) {
  const errors = []
  for (const [file, contents] of [...expected].sort(([a], [b]) => a.localeCompare(b))) {
    let actual = null
    try { actual = readFileSync(file) } catch {}
    if (!same(actual, contents)) errors.push(path.relative(repo, file).split(path.sep).join('/'))
  }
  if (errors.length) {
    console.error(`cópias geradas fora de sincronia:\n- ${errors.join('\n- ')}`)
    process.exit(1)
  }
  console.log('ok: cópias geradas sincronizadas com skills-and-tools/04-infrastructure')
} else {
  for (const [file, contents] of expected) {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, contents)
  }
  if (makeDist) await buildDist()
  console.log('ok: cópias do plugin Fred geradas a partir de skills-and-tools/04-infrastructure' + (makeDist ? ' e dist/ gerado' : ''))
}
