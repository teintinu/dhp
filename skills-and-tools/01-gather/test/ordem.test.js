import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createToolset } from '../lib/toolset.js'

async function fixture(files) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'gather-ordem-'))
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel)
    await mkdir(path.dirname(full), { recursive: true })
    await writeFile(full, content, 'utf8')
  }
  return dir
}

const card = (id, extra = '') => `# \`${id}\`\n\n> ${id}\n\n**história.** h\n\n**sai.** s\n${extra}`

test('req_ordenar renumerar cresce a largura quando a pasta passa de 99 itens', async () => {
  const files = {}
  for (let i = 1; i <= 100; i++) {
    files[`01-gather/01-product/${String(i).padStart(2, '0')}-f${i}.md`] = card(`f${i}`)
  }
  const dir = await fixture(files)
  try {
    const toolset = createToolset({ cwd: dir })
    const result = JSON.parse(await toolset.call('req_ordenar', { acao: 'renumerar', pasta: '01-product' }, { root: dir }))
    assert.equal(result.largura, 3)
    const names = (await readdir(path.join(dir, '01-gather/01-product'))).sort()
    assert.equal(names.length, 100)
    assert.ok(names.every((name) => /^\d{3}-/.test(name)))
    assert.equal(names[0], '001-f1.md')
    assert.equal(names[99], '100-f100.md')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('req_ordenar mover coloca X entre A e B e reescreve links', async () => {
  const dir = await fixture({
    '01-gather/01-product/01-a.md': card('a'),
    '01-gather/01-product/02-b.md': card('b'),
    '01-gather/01-product/03-c.md': `${card('c')}\nVeja [b](02-b.md).\n`,
  })
  try {
    const toolset = createToolset({ cwd: dir })
    const result = JSON.parse(await toolset.call('req_ordenar', {
      acao: 'mover', pasta: '01-product', arquivo: 'c', entre: ['a', 'b'],
    }, { root: dir }))
    assert.equal(result.renomeados, 2)
    const names = (await readdir(path.join(dir, '01-gather/01-product'))).sort()
    assert.deepEqual(names, ['01-a.md', '02-c.md', '03-b.md'])
    const c = await readFile(path.join(dir, '01-gather/01-product/02-c.md'), 'utf8')
    assert.match(c, /\[b\]\(03-b\.md\)/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('req_ordenar não renomeia sem dry_run e devolve o plano', async () => {
  const dir = await fixture({
    '01-gather/01-product/01-a.md': card('a'),
    '01-gather/01-product/03-c.md': card('c'),
  })
  try {
    const toolset = createToolset({ cwd: dir })
    const result = JSON.parse(await toolset.call('req_ordenar', {
      acao: 'renumerar', pasta: '01-product', dry_run: true,
    }, { root: dir }))
    assert.equal(result.dry_run, true)
    assert.deepEqual(result.itens.map((item) => item.para), ['01-a.md', '02-c.md'])
    const names = (await readdir(path.join(dir, '01-gather/01-product'))).sort()
    assert.deepEqual(names, ['01-a.md', '03-c.md'])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('req_meta normalizar remove Importância/Prioridade do conteúdo', async () => {
  const dir = await fixture({
    '01-gather/02-features/01-a/01-a.md': '# a\n\n> a\n\n## `x`\n> x\n> Importância: 1 Prioridade: 7\n\n**história.** h\n',
  })
  try {
    const toolset = createToolset({ cwd: dir })
    const result = JSON.parse(await toolset.call('req_meta', { acao: 'normalizar' }, { root: dir }))
    assert.ok(result.removidos >= 1)
    const text = await readFile(path.join(dir, '01-gather/02-features/01-a/01-a.md'), 'utf8')
    assert.doesNotMatch(text, /Importância|Prioridade/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
