#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { createToolset } from '../lib/toolset.js'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const rootAt = process.argv.indexOf('--root')
const root = rootAt >= 0 ? process.argv[rootAt + 1] : process.cwd()
if (!root || root.startsWith('--')) {
  process.stderr.write('uso: infra-phase-mcp [--root DIR]\n')
  process.exit(2)
}
const toolset = createToolset({ cwd: root })

function send(message) { process.stdout.write(`${JSON.stringify(message)}\n`) }
function result(id, value) { send({ jsonrpc: '2.0', id, result: value }) }
function failure(id, code, message) { send({ jsonrpc: '2.0', id, error: { code, message } }) }

const input = createInterface({ input: process.stdin, crlfDelay: Infinity })
input.on('line', async (line) => {
  if (!line.trim()) return
  let request
  try { request = JSON.parse(line) } catch {
    failure(null, -32700, 'JSON inválido')
    return
  }
  if (request.id === undefined) return
  try {
    if (request.method === 'initialize') {
      result(request.id, {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: '04-infrastructure', version: pkg.version },
      })
      return
    }
    if (request.method === 'ping') { result(request.id, {}); return }
    if (request.method === 'tools/list') {
      result(request.id, {
        tools: toolset.list().map((tool) => ({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
        })),
      })
      return
    }
    if (request.method === 'tools/call') {
      const name = request.params?.name
      const args = request.params?.arguments ?? {}
      if (!toolset.has(name)) { failure(request.id, -32602, `ferramenta não encontrada: ${name}`); return }
      try {
        const output = await toolset.call(name, args, { root: args.raiz ?? root })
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
