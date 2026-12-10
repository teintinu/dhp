import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('servidor MCP inicializa, lista e chama req_status', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'gather-mcp-'))
  await mkdir(path.join(dir, '01-gather/features/a'), { recursive: true })
  await writeFile(path.join(dir, '01-gather/features/a/f.md'), '# a\n\n> a\n\n## `x`\n> x\n> Importância: 1 Prioridade: 1\n\n**história.** h\n', 'utf8')
  const child = spawn(process.execPath, [path.join(base, 'bin/mcp.js'), '--root', dir], { stdio: ['pipe', 'pipe', 'pipe'] })
  const responses = new Map()
  let buffer = ''
  const done = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout MCP')), 5000)
    child.stdout.on('data', (data) => {
      buffer += data
      for (let at = buffer.indexOf('\n'); at >= 0; at = buffer.indexOf('\n')) {
        const line = buffer.slice(0, at)
        buffer = buffer.slice(at + 1)
        if (!line.trim()) continue
        const message = JSON.parse(line)
        if (message.id !== undefined) responses.set(message.id, message)
        if (responses.size === 3) { clearTimeout(timer); resolve() }
      }
    })
    child.stderr.on('data', (data) => reject(new Error(String(data))))
  })
  try {
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })}\n`)
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })}\n`)
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'req_status', arguments: {} } })}\n`)
    await done
    assert.equal(responses.get(1).result.protocolVersion, '2024-11-05')
    assert.equal(responses.get(2).result.tools.length, 38)
    const status = JSON.parse(responses.get(3).result.content[0].text)
    assert.equal(status.features, 1)
  } finally {
    child.kill()
    await rm(dir, { recursive: true, force: true })
  }
})
