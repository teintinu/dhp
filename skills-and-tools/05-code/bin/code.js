#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { createToolset } from '../lib/toolset.js'

function usage() {
  process.stderr.write([
    'uso:',
    '  code-phase tools',
    '  code-phase <ferramenta> [--json \'{"campo":"valor"}\'] [--file args.json] [--root DIR]',
    '',
  ].join('\n'))
}

function parseArgs(argv) {
  const out = { root: process.cwd(), json: null, file: null, positional: [] }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--root') out.root = argv[++i]
    else if (arg === '--json') out.json = argv[++i]
    else if (arg === '--file') out.file = argv[++i]
    else if (arg === '--help' || arg === '-h') out.help = true
    else out.positional.push(arg)
  }
  return out
}

const args = parseArgs(process.argv.slice(2))
if (args.help || !args.positional.length) {
  usage()
  process.exit(args.help ? 0 : 2)
}

const command = args.positional[0]
const toolset = createToolset({ cwd: args.root })

if (command === 'tools') {
  process.stdout.write(`${JSON.stringify(toolset.list(), null, 2)}\n`)
  process.exit(0)
}

if (!toolset.has(command)) {
  process.stderr.write(`ferramenta não encontrada: ${command}\n`)
  process.exit(2)
}

let payload = {}
if (args.file) payload = JSON.parse(readFileSync(args.file, 'utf8'))
else if (args.json) payload = JSON.parse(args.json)

try {
  const output = await toolset.call(command, payload, { root: args.root })
  process.stdout.write(`${output}\n`)
} catch (error) {
  process.stderr.write(`${error.message}\n`)
  process.exit(1)
}
