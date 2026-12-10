import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createToolset } from '../lib/toolset.js'

const exec = promisify(execFile)
const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

async function fixture() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'gather-skill-'))
  await mkdir(path.join(dir, '01-gather/features/a'), { recursive: true })
  await mkdir(path.join(dir, '01-gather/product'), { recursive: true })
  await writeFile(path.join(dir, '01-gather/features/a/f.md'), '# a\n\n> a\n\n## `x`\n> x\n> Importância: 1 Prioridade: 1\n\n**história.** h\n**quem usa.** u\n**entra.** e\n**sai.** s\n', 'utf8')
  return dir
}

test('toolset expõe todas as ferramentas req_* sem Host', async () => {
  const dir = await fixture()
  try {
    const toolset = createToolset({ cwd: dir })
    const names = toolset.list().map(tool => tool.name)
    assert.equal(names.length, 37)
    assert.ok(names.includes('req_status'))
    assert.ok(names.includes('req_validate'))
    assert.ok(names.includes('req_aplicar'))
    const status = JSON.parse(await toolset.call('req_status', {}, { root: dir }))
    assert.equal(status.features, 1)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('CLI lista ferramentas e executa req_status', async () => {
  const dir = await fixture()
  try {
    const listed = await exec(process.execPath, [path.join(base, 'bin/gather.js'), 'tools', '--root', dir])
    const tools = JSON.parse(listed.stdout)
    assert.ok(tools.some(tool => tool.name === 'req_validate'))
    const called = await exec(process.execPath, [path.join(base, 'bin/gather.js'), 'req_status', '--root', dir])
    const status = JSON.parse(called.stdout)
    assert.equal(status.features, 1)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
