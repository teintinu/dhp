#!/usr/bin/env node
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

function send(message) { process.stdout.write(`${JSON.stringify(message)}\n`) }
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
      result(request.id, { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'fred', version: '0.1.0' } })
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
      if (!tool) { failure(request.id, -32602, `ferramenta não encontrada: ${name}`); return }
      try {
        const output = await tool.execute(args.raiz ? args : { ...args, raiz: root }, {})
        result(request.id, { content: [{ type: 'text', text: String(output) }], isError: false })
      } catch (error) {
        result(request.id, { content: [{ type: 'text', text: String(error.message) }], isError: true })
      }
      return
    }
    failure(request.id, -32601, `método não suportado: ${request.method}`)
  } catch (error) {
    failure(request.id, -32603, String(error.message))
  }
})
