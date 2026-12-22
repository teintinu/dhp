#!/usr/bin/env node
import { createToolset } from '../lib/toolset.js'

const argv = process.argv.slice(2)
let root = process.cwd()
let jsonArg = null
const positional = []

for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--root') { root = argv[++i]; continue }
  if (argv[i] === '--json') { jsonArg = argv[++i]; continue }
  positional.push(argv[i])
}

const toolset = createToolset({ cwd: root })
const cmd = positional[0]

if (!cmd || cmd === '--help' || cmd === '-h') {
  console.log('uso: infra-phase tools [--root DIR] | infra-phase call <tool> [--json \'{}\'] [--root DIR]')
  process.exit(0)
}

if (cmd === 'tools') {
  console.log(JSON.stringify(toolset.list(), null, 2))
  process.exit(0)
}

const toolName = cmd === 'call' ? positional[1] : cmd
if (!toolName || !toolset.has(toolName)) {
  console.error(`ferramenta desconhecida: ${toolName || '(vazio)'}`)
  process.exit(2)
}

const args = jsonArg ? JSON.parse(jsonArg) : {}
try {
  const out = await toolset.call(toolName, { raiz: root, ...args }, { root })
  console.log(out)
} catch (error) {
  console.error(error.message)
  process.exit(1)
}
