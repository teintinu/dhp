import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { readFile, writeFile, readdir, stat } from 'node:fs/promises'
import { readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fixture, baseFiles, README } from './helpers.js'
import { apply } from '../lib/engine.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const source = path.resolve(here, '..')
const repo = path.resolve(source, '../..')

const FEATURE_X = '# x\n\n> x\n\n```\nImportância: 3\nPrioridade : 2\n```\n\n## `feature-x`\n\n**história.** h\n'
const GATHER_FEATURE = '01-gather/features/x/x.md'

async function walk(root, base = root, out = {}) {
  let entries
  try { entries = await readdir(root, { withFileTypes: true }) } catch { return out }
  for (const entry of entries) {
    const full = path.join(root, entry.name)
    if (entry.isDirectory()) await walk(full, base, out)
    else if (entry.isFile()) out[path.relative(base, full).split(path.sep).join('/')] = await readFile(full, 'utf8')
  }
  return out
}

function withManualBlock(text) {
  const lines = text.split('\n')
  const index = lines.findIndex((line) => line.startsWith('> '))
  lines.splice(index + 1, 0, '', '```', 'Importância: 9', 'Prioridade : 9', '```')
  return lines.join('\n')
}

test('01 skill carrega com source string e devolve o texto completo', async () => {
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
  assert.ok(skills[0].source.includes('# 02-architect'))
  assert.ok(skills[0].source.includes('## Comandos'))
  assert.equal(skills[0].source, skills[0].content)
})

test('02 arch_revisao iniciar não altera documento e cria tmp/02-architect/revisao.json', async () => {
  const repoFixture = await fixture(baseFiles())
  try {
    const before = await walk(path.join(repoFixture.base, '02-architect'))
    const started = await repoFixture.call('arch_revisao', { acao: 'iniciar' })
    assert.equal(started.iniciada, true)
    assert.equal(started.journal, 'tmp/02-architect/revisao.json')
    assert.equal(await repoFixture.exists('tmp/02-architect/revisao.json'), true)
    const ignore = await repoFixture.read('tmp/.gitignore')
    for (const line of ['01-gather/', '02-architect/', '.req-backup/']) assert.ok(ignore.includes(line))
    const after = await walk(path.join(repoFixture.base, '02-architect'))
    assert.deepEqual(after, before)
  } finally {
    await repoFixture.cleanup()
  }
})

test('03 arch_revisao diff só lista arquivos alterados', async () => {
  const repoFixture = await fixture(baseFiles())
  try {
    await repoFixture.call('arch_revisao', { acao: 'iniciar' })
    const file = '02-architect/pedidos/ui/tela-pedidos.md'
    const original = await repoFixture.read(file)
    await repoFixture.write(file, original.replace('acompanha o pedido do cliente', 'acompanha o pedido com progresso'))
    const diff = await repoFixture.call('arch_revisao', { acao: 'diff' })
    assert.deepEqual(diff.alterados.map((item) => item.arquivo), [file])
    assert.ok(diff.semAlteracao.includes('02-architect/README.md'))
    const done = await repoFixture.call('arch_revisao', { acao: 'concluir' })
    assert.deepEqual(done.alterados.map((item) => item.arquivo), [file])
    const again = await repoFixture.call('arch_revisao', { acao: 'diff' })
    assert.deepEqual(again.alterados, [])
  } finally {
    await repoFixture.cleanup()
  }
})

test('04 arch_review lote continua com cursor estável arquivo:linha após edição anterior', async () => {
  const repoFixture = await fixture(baseFiles())
  try {
    const first = await repoFixture.call('arch_review', { acao: 'lote', limite: 2000 })
    assert.ok(first.unidades.length > 0)
    assert.ok(typeof first.proximoCursor === 'string' && first.proximoCursor.includes(':'))
    const cursorFile = first.proximoCursor.split(':')[0]
    const readmePath = '02-architect/README.md'
    await repoFixture.write(readmePath, `${await repoFixture.read(readmePath)}\n<!-- linha adicionada antes do cursor -->\n`)
    const cursorFileAbs = path.join(repoFixture.base, cursorFile)
    if (cursorFile !== readmePath) {
      const current = await repoFixture.read(cursorFile)
      await repoFixture.write(cursorFile, `${current}\n<!-- cauda -->\n`)
      assert.ok(cursorFileAbs)
    }
    const second = await repoFixture.call('arch_review', { acao: 'lote', limite: 2000, cursor: first.proximoCursor })
    assert.ok(second.unidades.length > 0)
    assert.equal(second.unidades[0].arquivo, cursorFile)
  } finally {
    await repoFixture.cleanup()
  }
})

test('05 marcadores !! @@ ## só funcionam inline depois de texto', async () => {
  const repoFixture = await fixture({
    ...baseFiles(),
    '02-architect/pedidos/ui/marcas.md': [
      '# `marcas`',
      '',
      '> superfície com marcas',
      '',
      '**papéis.** `cliente`',
      '',
      '## ações',
      '',
      '| ação | tipo | alvo | papel |',
      '|---|---|---|---|',
      '| ver | query | `listar-pedidos` | `cliente` |',
      '',
      '## mostra',
      '',
      '| bloco | de onde vem | como aparece |',
      '|---|---|---|',
      '| pedidos | `listar-pedidos` | lista |',
      '',
      'lista !! trocar por mapa',
      '  !! começo não conta',
      '@@ começo não conta',
      '## título não conta',
      'preço ## revisar formatação',
      'papel @@ conferir permissão',
      '',
    ].join('\n'),
  })
  try {
    const listed = await repoFixture.call('arch_marca')
    assert.equal(listed.total, 3)
    const texts = listed.itens.map((item) => item.marca)
    assert.ok(texts.includes('trocar por mapa'))
    assert.ok(texts.includes('revisar formatação'))
    assert.ok(texts.includes('conferir permissão'))
    assert.equal(texts.includes('começo não conta'), false)
  } finally {
    await repoFixture.cleanup()
  }
})

test('06 arch_marca concluir preserva o texto anterior', async () => {
  const repoFixture = await fixture(baseFiles())
  try {
    const file = '02-architect/pedidos/ui/tela-pedidos.md'
    const original = await repoFixture.read(file)
    await repoFixture.write(file, original.replace('lista com status', 'lista com status !! trocar por mapa'))
    const listed = await repoFixture.call('arch_marca')
    const mark = listed.itens.find((item) => item.arquivo === file)
    assert.ok(mark)
    const done = await repoFixture.call('arch_marca', { acao: 'concluir', arquivo: file, linha: mark.linha })
    assert.equal(done.mudou, true)
    const after = await repoFixture.read(file)
    assert.ok(after.includes('lista com status'))
    assert.equal(after.includes('!! trocar por mapa'), false)
  } finally {
    await repoFixture.cleanup()
  }
})

test('07 diagnóstico não corta lista no meio e traz total/cursor/aviso', async () => {
  const missing = Array.from({ length: 100 }, (_, i) => `\`fantasma-${i}\``).join(', ')
  const repoFixture = await fixture({
    ...baseFiles(),
    '02-architect/pedidos/statements/muitos.md': [
      '# `muitos`',
      '',
      '> comando com muitas referências quebradas',
      '',
      '**recebe.** `x`',
      '**devolve.** nada',
      `**escreve em.** ${missing}`,
      '',
      '## entradas',
      '',
      '| nome | tipo | obrigatório | o que é | validação |',
      '|---|---|---|---|---|',
      '| `x` | `texto` | sim | algo | 1 a 10 caracteres |',
      '',
      '## efeito',
      '',
      'Nada.',
      '',
    ].join('\n'),
  })
  try {
    const result = await repoFixture.call('arch_validate')
    assert.ok(result.totalErros > 80)
    assert.equal(result.erros.length, 80)
    assert.equal(result.truncamento.erros.total, result.totalErros)
    assert.equal(result.truncamento.erros.exibidos, 80)
    assert.equal(result.truncamento.erros.cursor, 80)
    assert.ok(result.truncamento.erros.aviso)
    const review = await repoFixture.call('arch_review', { acao: 'diagnostico' })
    assert.equal(review.primeirosErros.length, 15)
    assert.equal(review.truncamento.erros.total, review.erros)
    assert.equal(review.truncamento.erros.cursor, 15)
    assert.ok(review.truncamento.erros.aviso)
  } finally {
    await repoFixture.cleanup()
  }
})

test('08 arch_validate agrega referência quebrada por causa raiz', async () => {
  const repoFixture = await fixture({
    ...baseFiles(),
    '02-architect/pedidos/statements/quebra.md': [
      '# `quebra`', '', '> comando quebrado', '',
      '**recebe.** `x`', '**devolve.** nada', '**escreve em.** `fantasma`', '',
      '## entradas', '', '| nome | tipo | obrigatório | o que é | validação |', '|---|---|---|---|---|', '| `x` | `texto` | sim | algo | 1 a 10 caracteres |', '',
      '## efeito', '', 'Nada.', '',
    ].join('\n'),
    '02-architect/pedidos/queries/leitura.md': [
      '# `leitura`', '', '> consulta quebrada', '',
      '**lê de.** `fantasma`', '**devolve.** nada', '',
    ].join('\n'),
  })
  try {
    const result = await repoFixture.call('arch_validate')
    const hits = result.erros.filter((message) => message.includes('`fantasma`'))
    assert.equal(hits.length, 1)
    assert.ok(hits[0].includes('statements/pedidos/quebra'))
    assert.ok(hits[0].includes('queries/pedidos/leitura'))
  } finally {
    await repoFixture.cleanup()
  }
})

test('09 arch_validate portao falha apenas quando a cobertura piora', async () => {
  const covering = [
    '# `abrir-pedido-x`', '', '> cobre a feature x', '',
    '**papéis.** `cliente`', '**recebe.** `x`', '**devolve.** nada', '**escreve em.** `pedido`',
    '**features.** `feature-x`', '',
    '## entradas', '', '| nome | tipo | obrigatório | o que é | validação |', '|---|---|---|---|---|', '| `x` | `texto` | sim | algo | 1 a 10 caracteres |', '',
    '## efeito', '', 'Cria.', '',
  ].join('\n')
  const repoFixture = await fixture({
    ...baseFiles(),
    [GATHER_FEATURE]: FEATURE_X,
    '02-architect/pedidos/statements/abrir-pedido-x.md': covering,
  })
  try {
    const created = await repoFixture.call('arch_validate', { portao: true })
    assert.equal(created.portao.passou, true)
    assert.equal(created.portao.criado, true)
    await repoFixture.write('02-architect/pedidos/statements/novo-erro.md', [
      '# `novo-erro`', '', '> comando com erro sem afetar cobertura', '',
      '**recebe.** `x`', '**devolve.** nada', '**escreve em.** `nao-existe`', '',
      '## entradas', '', '| nome | tipo | obrigatório | o que é | validação |', '|---|---|---|---|---|', '| `x` | `texto` | sim | algo | 1 a 10 caracteres |', '',
      '## efeito', '', 'Nada.', '',
    ].join('\n'))
    const stillPass = await repoFixture.call('arch_validate', { portao: true })
    assert.equal(stillPass.portao.passou, true)
    await repoFixture.write('02-architect/pedidos/statements/abrir-pedido-x.md', covering.replace('**features.** `feature-x`\n', ''))
    await assert.rejects(() => repoFixture.call('arch_validate', { portao: true }), /portão de cobertura falhou/)
  } finally {
    await repoFixture.cleanup()
  }
})

test('10 clone de artefato gera erro citando arquivo:linha e o irmão', async () => {
  const repoFixture = await fixture({
    ...baseFiles(),
    '02-architect/contas/entities/duplicado.md': [
      '# `duplicado`', '', '> quem compra', '',
      '**tabela.** contas.duplicado', '',
      '## campos', '',
      '| campo | tipo | obrigatório | o que guarda | validação |',
      '|---|---|---|---|---|',
      '| `id-do-duplicado` | `DuplicadoId` | sim | identificador | imutável |',
      '| `nome-do-duplicado` | `texto` | sim | como a pessoa é chamada | 1 a 120 caracteres |',
      '',
    ].join('\n'),
  })
  try {
    const result = await repoFixture.call('arch_validate')
    const clone = result.erros.find((message) => message.includes('possível clone'))
    assert.ok(clone)
    assert.ok(clone.includes('contas/entities/cliente.md'))
    assert.ok(clone.includes('contas/entities/duplicado.md'))
    assert.match(clone, /:\d+/)
  } finally {
    await repoFixture.cleanup()
  }
})

test('11 arch_meta mostra prioridade derivada da ordem de 01-gather e não editável', async () => {
  const repoFixture = await fixture({
    ...baseFiles(),
    '01-gather/02-features/01-core/01-primeira.md': '# `feature-primeira`\n\n> primeira na ordem\n\n**história.** h\n',
    '01-gather/02-features/01-core/02-segunda.md': '# `feature-segunda`\n\n> segunda na ordem\n\n**história.** h\n',
    '02-architect/pedidos/statements/abrir-pedido-x.md': [
      '# `abrir-pedido-x`', '', '> cobre a segunda feature', '',
      '**papéis.** `cliente`', '**recebe.** `x`', '**devolve.** nada', '**escreve em.** `pedido`',
      '**features.** `feature-segunda`', '',
      '## entradas', '', '| nome | tipo | obrigatório | o que é | validação |', '|---|---|---|---|---|', '| `x` | `texto` | sim | algo | 1 a 10 caracteres |', '',
      '## efeito', '', 'Cria.', '',
    ].join('\n'),
  })
  try {
    const meta = await repoFixture.call('arch_meta', { acao: 'listar' })
    const row = meta.itens.find((item) => item.arquivo === '02-architect/pedidos/statements/abrir-pedido-x.md')
    assert.ok(row)
    assert.equal(row.derivado, true)
    assert.equal(row.editavel, false)
    assert.equal(row.prioridade, 2)
    assert.equal(row.ordem, '02.01.02')
    assert.deepEqual(row.origem, ['feature-segunda'])
    await assert.rejects(() => repoFixture.call('arch_meta', { acao: 'definir', arquivo: '02-architect/pedidos/ui/tela-pedidos.md', prioridade: 2 }), /não editáveis/)
  } finally {
    await repoFixture.cleanup()
  }
})

test('12 arch_meta normalizar remove peso manual com dry_run', async () => {
  const files = baseFiles()
  const entity = '02-architect/pedidos/entities/pedido.md'
  files[entity] = withManualBlock(files[entity])
  files['02-architect/TODO.md'] = '# TODO\n\n> pendências\n\n```\nImportância: 9\nPrioridade : 9\n```\n\n## revisar\n'
  const repoFixture = await fixture(files)
  try {
    const dry = await repoFixture.call('arch_meta', { acao: 'normalizar', dry_run: true })
    assert.equal(dry.dry_run, true)
    assert.ok(dry.relatorio.length >= 2)
    assert.ok((await repoFixture.read(entity)).includes('Importância: 9'))
    assert.ok((await repoFixture.read('02-architect/TODO.md')).includes('Importância: 9'))
    const applied = await repoFixture.call('arch_meta', { acao: 'normalizar' })
    assert.ok(applied.removidos >= 2)
    assert.equal((await repoFixture.read(entity)).includes('Importância:'), false)
    assert.equal((await repoFixture.read('02-architect/TODO.md')).includes('Importância:'), false)
  } finally {
    await repoFixture.cleanup()
  }
})

test('13 arch_todo limpar remove duplicata e referência morta', async () => {
  const repoFixture = await fixture({
    ...baseFiles(),
    '02-architect/TODO.md': [
      '# TODO', '', '> pendências', '', '## revisar', '',
      '- [ ] **alto** — módulo x sem tela',
      '- [ ] **alto** — módulo x sem tela',
      '- [ ] **médio** — ver `02-architect/pedidos/entities/nao-existe.md:10`',
      '',
    ].join('\n'),
  })
  try {
    const result = await repoFixture.call('arch_todo', { acao: 'limpar' })
    assert.equal(result.totalRemovidos, 2)
    assert.ok(result.removidos.some((item) => item.motivo === 'duplicata exata'))
    assert.ok(result.removidos.some((item) => item.motivo.includes('não existe')))
    const text = await repoFixture.read('02-architect/TODO.md')
    assert.equal((text.match(/módulo x sem tela/g) ?? []).length, 1)
    assert.equal(text.includes('nao-existe.md:10'), false)
  } finally {
    await repoFixture.cleanup()
  }
  const empty = await fixture(baseFiles())
  try {
    const list = await empty.call('arch_todo', { acao: 'listar' })
    assert.equal(list.existe, false)
    const clean = await empty.call('arch_todo', { acao: 'limpar' })
    assert.equal(clean.totalRemovidos, 0)
  } finally {
    await empty.cleanup()
  }
})

test('14 arch_review registrar não duplica impacto', async () => {
  const repoFixture = await fixture(baseFiles())
  try {
    const first = await repoFixture.call('arch_review', { acao: 'registrar', achados: '**alto** — módulo x sem tela', impacto: 'alto' })
    assert.equal(first.registrados, 1)
    const second = await repoFixture.call('arch_review', { acao: 'registrar', achados: 'módulo x sem tela', impacto: 'baixo' })
    assert.equal(second.registrados, 0)
    assert.equal(second.ignorados, 1)
    const todo = await repoFixture.read('02-architect/TODO.md')
    assert.equal((todo.match(/módulo x sem tela/g) ?? []).length, 1)
  } finally {
    await repoFixture.cleanup()
  }
})

test('15 arch_ajuda imprime comandos e --gravar gera AGENTS.md curto sem índice', async () => {
  const repoFixture = await fixture(baseFiles())
  try {
    const help = await repoFixture.call('arch_ajuda')
    assert.ok(help.comandos.length >= 25)
    assert.ok(help.comandos.some((item) => item.comando === '/portao'))
    assert.ok(help.comandos.some((item) => item.comando === '/gravar-agents'))
    assert.ok(help.texto.includes('## Comandos'))
    const gravar = await repoFixture.call('arch_ajuda', { gravar: true })
    assert.equal(gravar.arquivo, '02-architect/AGENTS.md')
    const agents = await repoFixture.read('02-architect/AGENTS.md')
    const lines = agents.trimEnd().split('\n')
    assert.ok(lines.length <= 20)
    assert.ok(agents.includes('/status'))
    assert.ok(agents.includes('prioridade pertence à fase 01'))
    assert.equal(agents.includes('## Estrutura'), false)
    assert.equal(agents.includes('| processes'), false)
  } finally {
    await repoFixture.cleanup()
  }
})

test('16 CLI lista e chama ferramentas', async () => {
  const repoFixture = await fixture(baseFiles())
  try {
    const cli = path.join(source, 'bin', 'architect.js')
    const list = spawnSync(process.execPath, [cli, 'tools', '--root', repoFixture.base], { encoding: 'utf8' })
    assert.equal(list.status, 0, list.stderr)
    const tools = JSON.parse(list.stdout)
    assert.ok(Array.isArray(tools))
    assert.ok(tools.some((tool) => tool.name === 'arch_status'))
    assert.equal(tools.length, 23)
    const call = spawnSync(process.execPath, [cli, 'arch_status', '--root', repoFixture.base], { encoding: 'utf8' })
    assert.equal(call.status, 0, call.stderr)
    const status = JSON.parse(call.stdout)
    assert.equal(status.modulos, 3)
    assert.equal(typeof status.commit === 'string' || status.commit === null, true)
    assert.ok(status.corpusHash)
  } finally {
    await repoFixture.cleanup()
  }
})

test('17 MCP inicializa, lista e chama ferramenta', async () => {
  const repoFixture = await fixture(baseFiles())
  try {
    const child = spawn(process.execPath, [path.join(source, 'bin', 'mcp.js'), '--root', repoFixture.base], { stdio: ['pipe', 'pipe', 'pipe'] })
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
          if (responses.size === 4) { clearTimeout(timer); resolve() }
        }
      })
      child.stderr.on('data', (data) => reject(new Error(String(data))))
    })
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })}\n`)
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' })}\n`)
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/list' })}\n`)
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'arch_status', arguments: {} } })}\n`)
    await done
    child.kill()
    assert.equal(responses.get(1).result.protocolVersion, '2024-11-05')
    assert.deepEqual(responses.get(2).result, {})
    const tools = responses.get(3).result.tools
    assert.equal(tools.length, 23)
    assert.ok(tools.some((tool) => tool.name === 'arch_validate'))
    const status = JSON.parse(responses.get(4).result.content[0].text)
    assert.equal(status.modulos, 3)
  } finally {
    await repoFixture.cleanup()
  }
})

test('18 build --check do plugin único falha quando a cópia gerada está fora de sincronia', async () => {
  const build = path.join(repo, 'skills-and-tools', 'fred', 'scripts', 'build.mjs')
  const ok = spawnSync(process.execPath, [build, '--check'], { cwd: repo, encoding: 'utf8' })
  assert.equal(ok.status, 0, ok.stderr)
  const copyFile = path.join(repo, 'plugins', 'fred', 'lib', '02-architect.js')
  const original = readFileSync(copyFile)
  try {
    writeFileSync(copyFile, `${original.toString('utf8')}\n// fora de sincronia\n`)
    const broken = spawnSync(process.execPath, [build, '--check'], { cwd: repo, encoding: 'utf8' })
    assert.notEqual(broken.status, 0)
    assert.match(`${broken.stderr}${broken.stdout}`, /fora de sincronia/)
  } finally {
    writeFileSync(copyFile, original)
  }
})

test('19 nenhuma escrita fora de 02-architect e tmp por ferramenta que não seja de edição explícita', async () => {
  const repoFixture = await fixture({
    ...baseFiles(),
    [GATHER_FEATURE]: FEATURE_X,
  })
  try {
    const outside = async () => {
      const all = await walk(repoFixture.base)
      return Object.fromEntries(Object.entries(all).filter(([rel]) => !rel.startsWith('02-architect/') && !rel.startsWith('tmp/')))
    }
    const before = await outside()
    for (const [name, args] of [
      ['arch_status', {}],
      ['arch_validate', {}],
      ['arch_graph', {}],
      ['arch_list', {}],
      ['arch_find', { texto: 'pedido' }],
      ['arch_get', { id: 'pedido', tipo: 'entities' }],
      ['arch_references', { id: 'listar-pedidos' }],
      ['arch_requirements', { lista: true }],
      ['arch_review', { acao: 'diagnostico' }],
      ['arch_review', { acao: 'lote', limite: 2000 }],
      ['arch_review', { acao: 'arquivo', arquivo: 'pedidos/ui/tela-pedidos.md' }],
      ['arch_marca', {}],
      ['arch_meta', { acao: 'listar' }],
      ['arch_todo', { acao: 'listar' }],
      ['arch_ajuda', {}],
      ['arch_diff', {}],
      ['arch_revisao', { acao: 'iniciar' }],
      ['arch_revisao', { acao: 'diff' }],
      ['arch_revisao', { acao: 'estado' }],
      ['arch_revisao', { acao: 'concluir' }],
    ]) await repoFixture.call(name, args)
    assert.deepEqual(await outside(), before)
  } finally {
    await repoFixture.cleanup()
  }
})

test('20 01-gather continua intocado pelas ferramentas do 02', async () => {
  const repoFixture = await fixture({
    ...baseFiles(),
    [GATHER_FEATURE]: FEATURE_X,
  })
  try {
    const gather = async () => Object.fromEntries(Object.entries(await walk(repoFixture.base)).filter(([rel]) => rel.startsWith('01-gather/')))
    const before = await gather()
    await repoFixture.call('arch_scaffold', {})
    await repoFixture.call('arch_modules', { acao: 'definir', modulo: 'novo', o_que_e: 'novo módulo' })
    await repoFixture.call('arch_write', {
      tipo: 'entities', modulo: 'pedidos', id: 'extra',
      conteudo: '# `extra`\n\n> entidade extra\n\n**tabela.** pedidos.extra\n\n## campos\n\n| campo | tipo | obrigatório | o que guarda | validação |\n|---|---|---|---|---|\n| `id-da-extra` | `ExtraId` | sim | id | imutável |\n',
    })
    await repoFixture.call('arch_patch', { id: 'processar-pedido', acao: 'campo', campo: 'duração', valor: 'horas' })
    await repoFixture.call('arch_meta', { acao: 'normalizar' })
    await repoFixture.call('arch_todo', { acao: 'adicionar', texto: 'pendência teste', impacto: 'alto' })
    await repoFixture.call('arch_todo', { acao: 'limpar' })
    await repoFixture.call('arch_review', { acao: 'registrar', achados: 'achado teste', impacto: 'baixo' })
    await repoFixture.call('arch_ajuda', { gravar: true })
    await repoFixture.call('arch_revisao', { acao: 'iniciar' })
    await repoFixture.call('arch_revisao', { acao: 'concluir' })
    assert.deepEqual(await gather(), before)
  } finally {
    await repoFixture.cleanup()
  }
})

test('21 lê features de 01-gather com pastas numeradas e agrupa cobertura por família', async () => {
  const repoFixture = await fixture({
    ...baseFiles(),
    '01-gather/02-features/01-pedidos/01-comprar.md': '# pedidos\n\n> pedidos\n\n```\nImportância: 2\nPrioridade : 3\n```\n\n## `comprar`\n\n**história.** quer comprar.\n',
    '01-gather/02-features/02-contas/01-cadastrar.md': '# contas\n\n> contas\n\n## `cadastrar`\n\n**história.** quer cadastrar.\n',
  })
  try {
    const list = await repoFixture.call('arch_requirements', { lista: true })
    assert.equal(list.total, 2)
    assert.ok(list.porFamilia.pedidos)
    assert.ok(list.porFamilia.contas)
    const status = await repoFixture.call('arch_status')
    assert.equal(status.requisitos.percentual, 0)
    const validation = await repoFixture.call('arch_validate')
    assert.ok(validation.avisos.some((message) => message.includes('família `pedidos`') && message.includes('%')))
    assert.ok(validation.avisos.some((message) => message.includes('família `contas`') && message.includes('%')))
    const block = await repoFixture.call('arch_requirements', { id: 'comprar' })
    assert.match(block.corpo, /quer comprar/)
  } finally {
    await repoFixture.cleanup()
  }
})

test('22 valida regras de domínio: query que escreve, ciclo, entidade tipada e enum', async () => {
  const files = baseFiles()
  files['02-architect/README.md'] = [
    '# arquitetura', '', '> módulos', '',
    '## módulos', '', '| módulo | o que é | depende de |', '|---|---|---|',
    '| `pedidos` | pedidos | `contas` |',
    '| `contas` | contas | `pedidos` |', '',
    '## dependências externas', '', '| dependência | tipo | o que fornece | usada por |', '|---|---|---|---|',
  ].join('\n')
  files['02-architect/pedidos/queries/query-invalida.md'] = [
    '# `query-invalida`', '', '> tenta escrever em query', '',
    '**papéis.** `cliente`', '**lê de.** `pedido`', '**escreve em.** `pedido`', '**devolve.** lista', '',
  ].join('\n')
  files['02-architect/pedidos/entities/ruim.md'] = [
    '# `ruim`', '', '> entidade sem id tipado', '',
    '**tabela.** pedidos.ruim', '',
    '## campos', '', '| campo | tipo | obrigatório | o que é | validação |', '|---|---|---|---|---|',
    '| `id` | `texto` | sim | id errado | não vazio |',
    '| `nome` | `texto` | sim | sem entidade | 1 a 10 |', '',
  ].join('\n')
  files['02-architect/pedidos/types/enum-ruim.md'] = [
    '# `enum-ruim`', '', '> enum sem ícone', '',
    '**base.** enum', '',
    '## opções', '', '| id | descrição |', '|---|---|', '| `a` | opção a |', '',
  ].join('\n')
  const repoFixture = await fixture(files)
  try {
    const v = await repoFixture.call('arch_validate')
    assert.ok(v.erros.some((e) => /query.*nunca escreve|escreve em/i.test(e)))
    assert.ok(v.erros.some((e) => /ciclo/i.test(e)))
    assert.ok(v.erros.some((e) => /id-do-ruim|RuimId/i.test(e)))
    assert.ok(v.erros.some((e) => /ícone/i.test(e)))
  } finally {
    await repoFixture.cleanup()
  }
})

test('23 cobertura de 03-criteria e 04-rules e ferramenta arch_pendentes com escopo seletivo', async () => {
  const repoFixture = await fixture({
    ...baseFiles(),
    '01-gather/02-features/01-pedidos/01-comprar.md': '# `comprar`\n\n> comprar item\n\n**história.** comprar\n',
    '01-gather/02-features/01-pedidos/02-cancelar.md': '# `cancelar`\n\n> cancelar item\n\n**história.** cancelar\n',
    '01-gather/03-criteria/01-ordenar-ofertas.md': '# `ordenar-ofertas`\n\n> ordena ofertas\n',
    '01-gather/04-rules/01-sem-venda-negativa.md': '# `sem-venda-negativa`\n\n> proíbe valor negativo\n',
    '02-architect/pedidos/statements/comprar-item.md': [
      '# `comprar-item`', '', '> executa compra respeitando `sem-venda-negativa`', '',
      '**papéis.** `cliente`', '**recebe.** `valor`', '**devolve.** `PedidoId`', '**escreve em.** `pedido`',
      '**features.** `comprar`', '',
      '## entradas', '', '| nome | tipo | obrigatório | o que é | validação |', '|---|---|---|---|---|', '| `valor` | `moeda` | sim | valor | maior que zero |', '',
      '## efeito', '', 'Registra compra seguindo `sem-venda-negativa`.', '',
    ].join('\n'),
  })
  try {
    const before = await repoFixture.call('arch_pendentes')
    assert.equal(before.resumo.features.feitos, 1)
    assert.equal(before.resumo.features.pendentes, 1)
    assert.equal(before.resumo.regras.feitos, 1)
    assert.equal(before.resumo.criterios.pendentes, 1)
    const v1 = await repoFixture.call('arch_validate')
    assert.ok(v1.avisos.some((w) => w.includes('critérios') && w.includes('ordenar-ofertas')))

    // Define escopo seletivo apenas para a feature `comprar`
    const esc = await repoFixture.call('arch_pendentes', { acao: 'definir-escopo', features: ['comprar'] })
    assert.equal(esc.mudou, true)
    const after = await repoFixture.call('arch_pendentes')
    assert.equal(after.escopoAtivo, true)
    assert.equal(after.resumo.features.total, 1)
    assert.equal(after.resumo.features.feitos, 1)
    assert.equal(after.resumo.features.pendentes, 0)
    assert.equal(after.resumo.features.backlogForaDoEscopo, 1)
    assert.equal(after.backlogGather[0].id, 'cancelar')
  } finally {
    await repoFixture.cleanup()
  }
})

test('24 prefixo numérico Opção A (<NN>-<id>.md) não faz parte do identificador e é herdado via arch_ordenar', async () => {
  const repoFixture = await fixture({
    ...baseFiles(),
    '01-gather/02-features/01-pedidos/01-fechar.md': '# `fechar`\n\n> fechar pedido (prioridade 1)\n\n**história.** fechar\n',
    '01-gather/02-features/01-pedidos/02-abrir.md': '# `abrir`\n\n> abrir pedido (prioridade 2)\n\n**história.** abrir\n',
    '02-architect/pedidos/statements/abrir-pedido.md': [
      '# `abrir-pedido`', '', '> abre pedido', '',
      '**papéis.** `cliente`', '**recebe.** `valor`', '**devolve.** `PedidoId`', '**escreve em.** `pedido`',
      '**features.** `abrir`', '',
      '## entradas', '', '| nome | tipo | obrigatório | o que é | validação |', '|---|---|---|---|---|', '| `valor` | `moeda` | sim | valor | positivo |', '',
      '## efeito', '', 'Abre pedido.', '',
      '## referências', '', '- `abrir` — feature', '',
    ].join('\n'),
    '02-architect/pedidos/statements/fechar-pedido.md': [
      '# `fechar-pedido`', '', '> fecha pedido', '',
      '**papéis.** `cliente`', '**recebe.** `id-do-pedido`', '**devolve.** `booleano`', '**escreve em.** `pedido`',
      '**features.** `fechar`', '',
      '## entradas', '', '| nome | tipo | obrigatório | o que é | validação |', '|---|---|---|---|---|', '| `id-do-pedido` | `PedidoId` | sim | id | existente |', '',
      '## efeito', '', 'Fecha pedido.', '',
      '## referências', '', '- `fechar` — feature', '',
    ].join('\n'),
  })
  try {
    const plan = await repoFixture.call('arch_ordenar', { acao: 'listar', modulo: 'pedidos', tipo: 'statements' })
    const fecharItem = plan.itens.find((i) => i.id === 'fechar-pedido')
    const abrirItem = plan.itens.find((i) => i.id === 'abrir-pedido')
    assert.equal(fecharItem.prefixoEsperado, '01')
    assert.equal(abrirItem.prefixoEsperado, '02')

    const dry = await repoFixture.call('arch_ordenar', { acao: 'aplicar', modulo: 'pedidos', tipo: 'statements', dry_run: true })
    assert.equal(dry.seco, true)
    assert.equal(dry.renomeadosPorNivel.arquivos, 2)
    assert.equal(dry.renomeadosPorNivel.tipos, 1)

    const applied = await repoFixture.call('arch_ordenar', { acao: 'aplicar', modulo: 'pedidos', tipo: 'statements' })
    assert.equal(applied.mudou, true)
    assert.equal(applied.erros, 0)
    assert.ok(applied.plano.some((p) => p.nivel === 'tipo' && p.para.endsWith('03-statements')))
    assert.ok(applied.plano.some((p) => p.nivel === 'arquivo' && p.para.endsWith('01-fechar-pedido.md')))
    assert.ok(applied.plano.some((p) => p.nivel === 'arquivo' && p.para.endsWith('02-abrir-pedido.md')))

    // Identificador continua sem prefixo e arch_write atualiza o arquivo prefixado sem duplicar
    const got = await repoFixture.call('arch_get', { id: 'fechar-pedido' })
    assert.equal(got.id, 'fechar-pedido')
    assert.ok(got.arquivo.endsWith('03-statements/01-fechar-pedido.md'))
    const updated = await repoFixture.call('arch_write', {
      tipo: 'statements', modulo: 'pedidos', id: 'fechar-pedido',
      conteudo: got.corpo.replace('Fecha pedido.', 'Fecha pedido validado.'),
    })
    assert.ok(updated.arquivo.endsWith('03-statements/01-fechar-pedido.md'))
    assert.equal(updated.erros, 0)
  } finally {
    await repoFixture.cleanup()
  }
})

test('25 arch_refs exige acao explícita (listar ou gerar)', async () => {
  const repoFixture = await fixture(baseFiles())
  try {
    await assert.rejects(() => repoFixture.call('arch_refs', { id: 'processar-pedido' }), /acao obrigatória/)
    const listed = await repoFixture.call('arch_refs', { acao: 'listar', id: 'processar-pedido' })
    assert.equal(listed.id, 'processar-pedido')
    assert.ok(listed.total >= 1)
  } finally {
    await repoFixture.cleanup()
  }
})

test('26 numeração nos 3 níveis: módulos pela ordem do README, tipos fixos 01-processes..10-config e renumeração segura', async () => {
  const repoFixture = await fixture({
    ...baseFiles(),
    '02-architect/pedidos/config/limite-itens.md': [
      '# `limite-itens`', '', '> limite máximo de itens por pedido', '',
      '**tipo.** `inteiro`', '**padrão.** 50', '**efeito.** limita tamanho do pedido', '',
      '## referências', '', '- `pedido` — entidade afetada', '',
    ].join('\n'),
  })
  try {
    // 1. Aplica numeração completa nos 3 níveis (README atual: pedidos, catalogo, contas)
    const applied = await repoFixture.call('arch_ordenar', { acao: 'aplicar' })
    assert.equal(applied.mudou, true)
    assert.equal(applied.erros, 0)
    assert.equal(applied.renomeadosPorNivel.modulos, 3)
    assert.ok(applied.renomeadosPorNivel.tipos >= 8)

    // Verifica ordem fixa dos tipos (01-processes, 02-ui, 03-statements, ..., 10-config)
    const proc = await repoFixture.call('arch_get', { id: 'processar-pedido' })
    assert.equal(proc.arquivo, '02-architect/01-pedidos/01-processes/01-processar-pedido.md')
    const ui = await repoFixture.call('arch_get', { id: 'tela-pedidos' })
    assert.equal(ui.arquivo, '02-architect/01-pedidos/02-ui/01-tela-pedidos.md')
    const cfg = await repoFixture.call('arch_get', { id: 'limite-itens' })
    assert.equal(cfg.arquivo, '02-architect/01-pedidos/10-config/01-limite-itens.md')
    const prod = await repoFixture.call('arch_get', { id: 'produto' })
    assert.equal(prod.arquivo, '02-architect/02-catalogo/06-entities/01-produto.md')
    const cli = await repoFixture.call('arch_get', { id: 'cliente', tipo: 'entities' })
    assert.equal(cli.arquivo, '02-architect/03-contas/06-entities/01-cliente.md')

    // 2. Reordena módulos no README (ex.: catalogo antes de pedidos, contas no final) e renumera em disco
    const reordered = await repoFixture.call('arch_modules', {
      acao: 'ordenar',
      ordem: ['catalogo', 'pedidos', 'contas'],
    })
    assert.deepEqual(reordered.ordemLeitura, ['catalogo', 'pedidos', 'contas'])
    assert.equal(reordered.mudou, true)

    // Validador avisa que prefixos em disco estão defasados
    const valBefore = await repoFixture.call('arch_validate')
    assert.equal(valBefore.erros.length, 0)
    assert.ok(valBefore.avisos.some((w) => w.includes('01-pedidos') && w.includes('02-')))

    // Renumera em disco sem colisão (troca 01-pedidos <-> 02-catalogo)
    const renumbered = await repoFixture.call('arch_ordenar', { acao: 'aplicar' })
    assert.equal(renumbered.erros, 0)
    assert.equal(renumbered.renomeadosPorNivel.modulos, 2)
    const prodAfter = await repoFixture.call('arch_get', { id: 'produto' })
    assert.equal(prodAfter.arquivo, '02-architect/01-catalogo/06-entities/01-produto.md')
    const procAfter = await repoFixture.call('arch_get', { id: 'processar-pedido' })
    assert.equal(procAfter.arquivo, '02-architect/02-pedidos/01-processes/01-processar-pedido.md')
    assert.equal(procAfter.modulo, 'pedidos')
    assert.equal(procAfter.tipo, 'processes')

    // 3. Definir novo módulo (ex.: plugin no final) cria pasta já numerada e atualizar existente preserva posição
    const addPlugin = await repoFixture.call('arch_modules', {
      acao: 'definir',
      modulo: 'plugin-pagamentos',
      o_que_e: 'integração de pagamento como plugin',
    })
    assert.equal(addPlugin.posicao, 4)
    assert.equal(addPlugin.pasta, '02-architect/04-plugin-pagamentos')

    const editFirst = await repoFixture.call('arch_modules', {
      acao: 'definir',
      modulo: 'catalogo',
      o_que_e: 'catálogo principal de produtos',
    })
    assert.equal(editFirst.posicao, 1)
    const listedMods = await repoFixture.call('arch_modules', { acao: 'listar' })
    assert.deepEqual(listedMods.ordemLeitura, ['catalogo', 'pedidos', 'contas', 'plugin-pagamentos'])

    // 4. Idempotência: repetir arch_ordenar não faz nada
    const noop = await repoFixture.call('arch_ordenar', { acao: 'aplicar' })
    assert.equal(noop.mudou, false)
    assert.equal(noop.renomeados, 0)
  } finally {
    await repoFixture.cleanup()
  }
})
