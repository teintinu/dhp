#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const source = path.resolve(scriptDir, '..')
const dist = path.join(source, 'dist')
const args = new Set(process.argv.slice(2))
const check = args.has('--check')
const makeDist = args.has('--dist')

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
  console.log('ok: skill 02-architect é fonte única; o plugin unificado é verificado por skills-and-tools/fred/scripts/build.mjs --check')
} else {
  if (makeDist) await buildDist()
  console.log('ok: skill 02-architect pronta' + (makeDist ? ' e dist/ gerado' : ''))
}
