#!/usr/bin/env node
import { createToolset } from '../lib/toolset.js'

function take(argv, flag) {
  const index = argv.indexOf(flag)
  if (index < 0) return null
  const value = argv[index + 1]
  if (value === undefined || value.startsWith('--')) throw new Error(`${flag} exige valor`)
  argv.splice(index, 2)
  return value
}

function parseValue(value) {
  if (value === 'true') return true
  if (value === 'false') return false
  if (value === 'null') return null
  if (/^-?\d+(?:\.\d+)?$/.test(value)) return Number(value)
  return value
}

function collectArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i++) {
    const item = argv[i]
    if (!item.startsWith('--')) throw new Error(`argumento inesperado: ${item}`)
    const key = item.slice(2)
    if (!key) throw new Error('argumento vazio')
    if (key === 'json') {
      const raw = argv[++i]
      if (raw === undefined) throw new Error('--json exige um objeto JSON')
      Object.assign(args, JSON.parse(raw))
      continue
    }
    const next = argv[i + 1]
    if (next === undefined || next.startsWith('--')) args[key] = true
    else { args[key] = parseValue(next); i++ }
  }
  return args
}

function usage() {
  return `uso:
  architect tools [--root DIR]
  architect call <arch_*> [--json '{...}'] [--root DIR]
  architect <arch_*> [--json '{...}'] [--root DIR]

O root padrão é o diretório atual. A saída é o JSON/texto da ferramenta.`
}

async function main() {
  const argv = process.argv.slice(2)
  if (argv.length === 0 || argv[0] === 'help' || argv[0] === '--help' || argv[0] === '-h') {
    process.stdout.write(`${usage()}\n`)
    return
  }
  const root = take(argv, '--root') ?? process.cwd()
  const toolset = createToolset({ cwd: root })
  if (argv[0] === 'tools' || argv[0] === 'list') {
    process.stdout.write(`${JSON.stringify(toolset.list(), null, 2)}\n`)
    return
  }
  if (argv[0] === 'call') argv.shift()
  const name = argv.shift()
  if (!name) throw new Error('informe a ferramenta')
  const args = collectArgs(argv)
  const output = await toolset.call(name, args, { root })
  process.stdout.write(`${String(output)}\n`)
}

main().catch((error) => {
  process.stderr.write(`${JSON.stringify({ erro: error.message }, null, 2)}\n`)
  process.exitCode = 1
})
