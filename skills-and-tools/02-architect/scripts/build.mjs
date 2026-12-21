#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const source = path.resolve(scriptDir, '..')
const repo = path.resolve(source, '../..')
const plugin = path.join(repo, 'plugins', '02-architect')
const pluginSkill = path.join(plugin, 'skills', '02-architect')
const dist = path.join(source, 'dist')
const args = new Set(process.argv.slice(2))
const check = args.has('--check')
const makeDist = args.has('--dist')

const PLUGIN_INDEX = `// Gerado por skills-and-tools/02-architect/scripts/build.mjs; não edite à mão.
import { apply as applyEngine, inject, name } from './lib/engine.js'

export { inject, name }

export function apply(ctx, config = {}) {
  return applyEngine(ctx, { ...config, skillFile: '../skills/02-architect/SKILL.md' })
}
`

const expected = new Map()
expected.set(path.join(plugin, 'index.js'), PLUGIN_INDEX)
expected.set(path.join(plugin, 'lib', 'engine.js'), readFileSync(path.join(source, 'lib', 'engine.js')))

function collect(dir, base = dir, out = new Map()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) collect(full, base, out)
    else if (entry.isFile()) out.set(path.relative(base, full).split(path.sep).join('/'), readFileSync(full))
  }
  return out
}

for (const [rel, bytes] of collect(path.join(source, 'references'))) expected.set(path.join(pluginSkill, 'references', rel), bytes)
for (const [rel, bytes] of collect(path.join(source, 'templates'))) expected.set(path.join(pluginSkill, 'templates', rel), bytes)
expected.set(path.join(pluginSkill, 'SKILL.md'), readFileSync(path.join(source, 'SKILL.md')))

function current(file) {
  try { return readFileSync(file) } catch { return null }
}

function same(a, b) {
  if (a === null || b === null) return a === b
  return Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0
}

function generatedFiles(root) {
  const out = []
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) visit(full)
      else if (entry.isFile()) out.push(path.relative(root, full).split(path.sep).join('/'))
    }
  }
  if (existsSync(root)) visit(root)
  return new Set(out)
}

function checkGenerated() {
  const errors = []
  for (const [file, contents] of [...expected].sort(([a], [b]) => a.localeCompare(b))) {
    const actual = current(file)
    if (!same(actual, contents)) errors.push(path.relative(repo, file).split(path.sep).join('/'))
  }
  const wanted = new Set([...expected.keys()].map((file) => path.relative(pluginSkill, file).split(path.sep).join('/')))
  for (const rel of generatedFiles(pluginSkill)) {
    if (!wanted.has(rel)) errors.push(`plugins/02-architect/skills/02-architect/${rel} (sobra)`)
  }
  for (const rel of generatedFiles(path.join(plugin, 'lib'))) {
    if (rel !== 'engine.js') errors.push(`plugins/02-architect/lib/${rel} (sobra)`)
  }
  return errors
}

function writeGenerated() {
  for (const [file, contents] of expected) {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, contents)
  }
  const wanted = new Set([...expected.keys()].map((file) => path.relative(pluginSkill, file).split(path.sep).join('/')))
  for (const rel of generatedFiles(pluginSkill)) {
    if (!wanted.has(rel)) rmSync(path.join(pluginSkill, rel), { force: true })
  }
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
      else if (entry.isFile() && !full.endsWith('manifest.json')) {
        files[path.relative(dist, full).split(path.sep).join('/')] = hash(full)
      }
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

if (check) {
  const errors = checkGenerated()
  if (errors.length) {
    console.error(`cópias geradas fora de sincronia:\n- ${errors.join('\n- ')}`)
    process.exit(1)
  }
  console.log('ok: plugin usa a skill gerada a partir de skills-and-tools/02-architect')
} else {
  writeGenerated()
  if (makeDist) await buildDist()
  console.log('ok: skill e cópias do plugin geradas')
}
