import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fixture, baseFiles, README } from './helpers.js'
import { apply } from '../index.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const pluginRoot = path.resolve(here, '..')
const FEATURE_X = '# x\n\n> x\n\n```\nImportância: 3\nPrioridade : 2\n```\n\n## `feature-x`\n\n**história.** h\n'

test('skill do plugin carrega com source string e devolve o texto completo', async () => {
  const skills = []
  const ctx = {
    tools: { register: () => {} },
    skills: { register: (def) => skills.push(def) },
    workingDirectory: { get: () => process.cwd() },
    logger: { warn: () => {} },
  }
  apply(ctx, {})
  assert.equal(skills.length, 1)
  assert.equal(skills[0].name, '02-architect')
  assert.equal(typeof skills[0].source, 'string')
  assert.equal(typeof skills[0].content, 'string')
  assert.ok(skills[0].source.includes('# 02-architect'))
  assert.ok(skills[0].source.includes('## Comandos'))
})

test('plugin continua instalável sozinho com engine e skill gerados', async () => {
  const pkg = JSON.parse(await readFile(path.join(pluginRoot, 'package.json'), 'utf8'))
  assert.ok(pkg.files.includes('lib/**'))
  assert.ok(pkg.files.includes('skills/**'))
  assert.ok(pkg.description.includes('skill portátil'))
  const index = await readFile(path.join(pluginRoot, 'index.js'), 'utf8')
  assert.match(index, /Gerado por skills-and-tools\/02-architect/)
  assert.match(index, /\.\/lib\/engine\.js/)
  assert.equal(index.includes('skills-and-tools/02-architect/lib'), false)
})

test('projeto válido não tem erro e status conta módulos e tipos', async () => {
  const repo = await fixture(baseFiles())
  try {
    const result = await repo.call('arch_validate')
    assert.deepEqual(result.erros, [])
    assert.equal(result.totalErros, 0)
    const status = await repo.call('arch_status')
    assert.equal(status.modulos, 3)
    assert.equal(status.porTipo.entities, 3)
    assert.equal(status.total, 10)
    assert.equal(status.derivacao.editavel, false)
    assert.ok(status.corpusHash)
  } finally {
    await repo.cleanup()
  }
})

test('escrita aceita dry_run, devolve diff e validação', async () => {
  const repo = await fixture({ '02-architect/README.md': README })
  try {
    const result = await repo.call('arch_write', {
      tipo: 'entities', modulo: 'pedidos', id: 'rascunho', dry_run: true,
      conteudo: '# `rascunho`\n\n> teste\n\n**tabela.** pedidos.rascunho\n\n## campos\n\n| campo | tipo | obrigatório | o que guarda | validação |\n|---|---|---|---|---|\n| `id-do-rascunho` | `RascunhoId` | sim | id | imutável |\n',
    })
    assert.equal(result.seco, true)
    assert.equal(result.mudou, true)
    assert.equal(await repo.exists('02-architect/pedidos/entities/rascunho.md'), false)
    assert.ok(result.diff.mudou)
  } finally {
    await repo.cleanup()
  }
})

test('arch_revisao iniciar não muta documentos e grava journal em tmp', async () => {
  const repo = await fixture(baseFiles())
  try {
    const before = await repo.read('02-architect/pedidos/ui/tela-pedidos.md')
    const started = await repo.call('arch_revisao', { acao: 'iniciar' })
    assert.equal(started.iniciada, true)
    assert.equal(started.journal, 'tmp/02-architect/revisao.json')
    assert.equal(await repo.exists('tmp/02-architect/revisao.json'), true)
    assert.equal(await repo.read('02-architect/pedidos/ui/tela-pedidos.md'), before)
  } finally {
    await repo.cleanup()
  }
})

test('marcas inline preservam o texto anterior ao concluir', async () => {
  const repo = await fixture(baseFiles())
  try {
    const file = '02-architect/pedidos/ui/tela-pedidos.md'
    const original = await repo.read(file)
    await repo.write(file, original.replace('lista com status', 'lista com status !! trocar por mapa'))
    const listed = await repo.call('arch_marca')
    const mark = listed.itens.find((item) => item.arquivo === file)
    assert.ok(mark)
    await repo.call('arch_marca', { acao: 'concluir', arquivo: file, linha: mark.linha })
    const after = await repo.read(file)
    assert.ok(after.includes('lista com status'))
    assert.equal(after.includes('!! trocar por mapa'), false)
  } finally {
    await repo.cleanup()
  }
})

test('arch_meta mostra prioridade derivada e recusa edição manual', async () => {
  const repo = await fixture({
    ...baseFiles(),
    '01-gather/02-features/01-x/01-feature-x.md': '# `feature-x`\n\n> feature x\n',
    '02-architect/pedidos/statements/abrir-pedido-x.md': [
      '# `abrir-pedido-x`', '', '> cobre a feature x', '',
      '**papéis.** `cliente`', '**recebe.** `x`', '**devolve.** nada', '**escreve em.** `pedido`',
      '**features.** `feature-x`', '',
      '## entradas', '', '| nome | tipo | obrigatório | o que é | validação |', '|---|---|---|---|---|', '| `x` | `texto` | sim | algo | 1 a 10 caracteres |', '',
      '## efeito', '', 'Cria.', '',
    ].join('\n'),
  })
  try {
    const meta = await repo.call('arch_meta', { acao: 'listar' })
    const row = meta.itens.find((item) => item.arquivo === '02-architect/pedidos/statements/abrir-pedido-x.md')
    assert.equal(row.derivado, true)
    assert.equal(row.editavel, false)
    assert.equal(row.prioridade, 1)
    assert.equal(row.ordem, '02.01.01')
    await assert.rejects(() => repo.call('arch_meta', { acao: 'definir', arquivo: '02-architect/README.md', prioridade: 1 }), /não editáveis/)
  } finally {
    await repo.cleanup()
  }
})

test('arch_ajuda grava AGENTS curto e arch_todo limpa duplicata', async () => {
  const repo = await fixture({
    ...baseFiles(),
    '02-architect/TODO.md': '# TODO\n\n> p\n\n## revisar\n\n- [ ] **alto** — x\n- [ ] **alto** — x\n',
  })
  try {
    const help = await repo.call('arch_ajuda')
    assert.ok(help.comandos.some((item) => item.comando === '/revisar-tudo'))
    await repo.call('arch_ajuda', { gravar: true })
    const agents = await repo.read('02-architect/AGENTS.md')
    assert.ok(agents.trimEnd().split('\n').length <= 20)
    assert.ok(agents.includes('/status'))
    const clean = await repo.call('arch_todo', { acao: 'limpar' })
    assert.equal(clean.totalRemovidos, 1)
    const text = await repo.read('02-architect/TODO.md')
    assert.equal((text.match(/- \[ \] \*\*alto\*\* — x/g) ?? []).length, 1)
  } finally {
    await repo.cleanup()
  }
})

test('validação agrega referência quebrada e detecta clone com irmão', async () => {
  const repo = await fixture({
    ...baseFiles(),
    '02-architect/pedidos/statements/quebra.md': [
      '# `quebra`', '', '> quebrado', '', '**recebe.** `x`', '**devolve.** nada', '**escreve em.** `fantasma`', '',
      '## entradas', '', '| nome | tipo | obrigatório | o que é | validação |', '|---|---|---|---|---|', '| `x` | `texto` | sim | algo | 1 a 10 caracteres |', '',
      '## efeito', '', 'Nada.', '',
    ].join('\n'),
    '02-architect/contas/entities/duplicado.md': [
      '# `duplicado`', '', '> quem compra', '', '**tabela.** contas.duplicado', '',
      '## campos', '', '| campo | tipo | obrigatório | o que guarda | validação |', '|---|---|---|---|---|',
      '| `id-do-duplicado` | `DuplicadoId` | sim | identificador | imutável |', '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('arch_validate')
    const missing = result.erros.filter((message) => message.includes('`fantasma`'))
    assert.equal(missing.length, 1)
    const clone = result.erros.find((message) => message.includes('possível clone'))
    assert.ok(clone)
    assert.ok(clone.includes('cliente.md'))
    assert.ok(clone.includes('duplicado.md'))
  } finally {
    await repo.cleanup()
  }
})
