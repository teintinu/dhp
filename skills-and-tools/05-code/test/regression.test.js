import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { baseProject, fixture } from './helpers.js'

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('01 skill 05-code carrega com source e content string completos', async () => {
  const f = await fixture()
  try {
    const skill = f.toolset.skill('05-code')
    assert.ok(skill)
    assert.equal(typeof skill.source, 'string')
    assert.equal(typeof skill.content, 'string')
    assert.ok(skill.source.includes('Time Scrum'))
    assert.ok(skill.source.includes('PR criado e aplicado/mergeado'))
  } finally {
    await f.cleanup()
  }
})

test('02 code_scaffold gera VERSION, workflows alpha/beta/prod + release-tag, AGENTS curto e estado Scrum em tmp/05-code/', async () => {
  const f = await fixture(baseProject())
  try {
    const dry = await f.call('code_scaffold', { projeto: 'loja', dry_run: true })
    assert.equal(dry.seco, true)
    assert.equal(existsSync(path.join(f.base, '05-code/VERSION')), false)

    const res = await f.call('code_scaffold', { projeto: 'loja' })
    assert.equal(res.mudou, true)
    assert.ok(existsSync(path.join(f.base, '05-code/VERSION')))
    assert.ok(existsSync(path.join(f.base, '05-code/workflows/deploy-alpha.yml')))
    assert.ok(existsSync(path.join(f.base, '05-code/workflows/promote-beta.yml')))
    assert.ok(existsSync(path.join(f.base, '05-code/workflows/promote-prod.yml')))
    assert.ok(existsSync(path.join(f.base, '05-code/workflows/release-tag.yml')))
    assert.equal(existsSync(path.join(f.base, '05-code/infrastructure.md')), false, 'infrastructure.md pertence exclusivamente a 04-infrastructure/')
    assert.equal(existsSync(path.join(f.base, '05-code/subprojetos.json')), false, 'subprojetos.json pertence exclusivamente a 04-infrastructure/')
    assert.ok(existsSync(path.join(f.base, 'tmp/05-code/scrum/backlog.json')))
    const agents = await f.read('05-code/AGENTS.md')
    assert.ok(agents.trim().split('\n').length <= 20)
  } finally {
    await f.cleanup()
  }
})

test('03 Scrum paralelo lê 04-infrastructure aprovada, executa ondas sem conflito e alerta se escopo crescer', async () => {
  const f = await fixture(baseProject({ approvedInfra: false }))
  try {
    await f.call('code_scaffold', { projeto: 'loja' })
    await assert.rejects(() => f.call('code_sprint', { acao: 'criar', id: 'sprint-01' }), /04-infrastructure ainda não aprovada/)
  } finally {
    await f.cleanup()
  }

  const f2 = await fixture(baseProject({ approvedInfra: true }))
  try {
    await f2.call('code_scaffold', { projeto: 'loja' })
    const pendBefore = await f2.call('code_pendentes')
    assert.equal(pendBefore.faltam02.total, 2)

    const bl = await f2.call('code_backlog', { acao: 'derivar' })
    assert.equal(bl.total, 3)
    assert.ok(bl.arquivo.startsWith('tmp/05-code/scrum/'))

    await f2.call('code_sprint', { acao: 'criar', id: 'sprint-01', objetivo: 'MVP pedidos' })
    await f2.call('code_tarefa', { id: 't1', titulo: 'Implementar abrir-pedido', papel: 'dev-backend', arquivos: ['05-code/core-api/abrir.js'], status: 'pendente' })
    await f2.call('code_tarefa', { id: 't2', titulo: 'Implementar listar-pedidos', papel: 'dev-backend', arquivos: ['05-code/core-api/listar.js'], status: 'pendente' })
    await f2.call('code_tarefa', { id: 't3', titulo: 'Testes QA Gherkin', papel: 'qa', arquivos: ['05-code/core-api/abrir.test.js'], dependencias: ['t1', 't2'], status: 'pendente' })

    const planned = await f2.call('code_sprint', { acao: 'planejar-ondas', id: 'sprint-01' })
    assert.deepEqual(planned.sprints[0].ondas[0].tarefasParalelas, ['t1', 't2'])
    assert.deepEqual(planned.sprints[0].ondas[1].tarefasParalelas, ['t3'])

    await f2.call('code_write_lote', {
      itens: [
        { arquivo: 'core-api/abrir.js', conteudo: '// @arch abrir-pedido\n// @gather criar-pedido\n// @proto criar-pedido\n// @statement\nexport function abrir(repo) { return repo.insert("pedidos", {}) }\n' },
        { arquivo: 'core-api/listar.js', conteudo: '// @arch listar-pedidos\n// @gather criar-pedido\n// @query\nexport function listar(repo) { return repo.find("pedidos") }\n' },
      ],
    })
    const ver = await f2.call('code_verificar', { subprojeto: 'core-api' })
    assert.equal(ver.sucesso, true)
    assert.equal(ver.executado, 2)

    await f2.call('code_tarefa', { id: 't1', status: 'pronta', dod_ok: true })
    await f2.call('code_tarefa', { id: 't2', status: 'pronta', dod_ok: true })
    await f2.call('code_tarefa', { id: 't3', status: 'pronta', dod_ok: true })
    const integrated = await f2.call('code_sprint', { acao: 'integrar', id: 'sprint-01' })
    assert.equal(integrated.sprints[0].status, 'concluida')
    assert.equal(integrated.sprints[0].integracoes[0].aprovada, true)

    const rast = await f2.call('code_rastreabilidade')
    assert.equal(rast.cobertura.arch.percentual, 100)

    // Novo NFR em 01-gather/04-rules/ dispara alerta para reabrir 04-infrastructure
    await f2.write('01-gather/04-rules/02-offline-24h.md', '# `offline-24h`\n\n> funcionar offline por 24h\n')
    await assert.rejects(() => f2.call('code_sprint', { acao: 'criar', id: 'sprint-02' }), /reabrir-fase 04-infrastructure/)
  } finally {
    await f2.cleanup()
  }
})

test('04 validação detecta query que escreve, referência quebrada agregada, clone e conflito de onda', async () => {
  const f = await fixture(baseProject())
  try {
    await f.call('code_scaffold', { projeto: 'loja' })
    await f.call('code_write', { arquivo: 'core-api/a.js', conteudo: '// @arch fantasma\n// @query\nexport function bad(repo) { return repo.insert("x", { a: 1, b: 2 }) }\n' })
    await f.call('code_write', { arquivo: 'core-api/b.js', conteudo: '// @arch fantasma\nexport function bad(repo) { return repo.insert("x", { a: 1, b: 2 }) }\n' })
    await f.call('code_sprint', { acao: 'criar', id: 's1' })
    await f.call('code_tarefa', { id: 'x1', arquivos: ['05-code/core-api/shared.js'], onda: 1 })
    await f.call('code_tarefa', { id: 'x2', arquivos: ['05-code/core-api/shared.js'], onda: 1 })
    const v = await f.call('code_validate')
    assert.equal(v.valido, false)
    assert.equal(v.erros.filter((e) => e.includes('`fantasma`')).length, 1)
    assert.ok(v.erros.some((e) => e.includes('@query contém operação de escrita')))
    assert.ok(v.erros.some((e) => e.includes('possível clone')))
    assert.ok(v.erros.some((e) => e.includes('conflito de escrita paralela')))
  } finally {
    await f.cleanup()
  }
})

test('05 revisão incremental, marcas inline, todo limpar, meta normalizar e isolamento 01/02/03/04', async () => {
  const f = await fixture(baseProject())
  try {
    const snap01 = await f.read('01-gather/02-features/01-pedidos/01-criar-pedido.md')
    const snap02 = await f.read('02-architect/pedidos/statements/01-abrir-pedido.md')
    const snap03 = await f.read('03-prototype/src/data/features/criar-pedido.feature')
    const snap04 = await f.read('04-infrastructure/infrastructure.md')
    await f.call('code_scaffold', { projeto: 'loja' })
    await f.call('code_write', { arquivo: 'core-api/app.js', conteudo: '// @arch abrir-pedido\nexport const x = 1 // !! revisar tipo\n' })

    const rev = await f.call('code_revisao', { acao: 'iniciar' })
    assert.equal(rev.semMutacao, true)
    assert.ok(existsSync(path.join(f.base, 'tmp/05-code/revisao.json')))

    const marcas = await f.call('code_marca')
    assert.equal(marcas.total, 1)
    await f.call('code_marca', { acao: 'concluir', arquivo: marcas.itens[0].arquivo, linha: marcas.itens[0].linha })
    const after = await f.read('05-code/core-api/app.js')
    assert.ok(after.includes('export const x = 1'))
    assert.equal(after.includes('!! revisar tipo'), false)

    const diffRev = await f.call('code_revisao', { acao: 'diff' })
    assert.ok(diffRev.alterados.includes('05-code/core-api/app.js'))
    await f.call('code_revisao', { acao: 'concluir' })

    await f.call('code_review', { acao: 'registrar', achados: 'item 1\nitem 1\nver `05-code/morto.js:2`', impacto: 'alto' })
    const cleaned = await f.call('code_todo', { acao: 'limpar' })
    assert.ok(cleaned.removidas >= 1)

    await assert.rejects(() => f.call('code_meta', { acao: 'definir' }), /não editáveis/)
    await assert.rejects(() => f.call('code_write', { arquivo: '../04-infrastructure/infrastructure.md', conteudo: 'x' }), /bloqueada/)

    assert.equal(await f.read('01-gather/02-features/01-pedidos/01-criar-pedido.md'), snap01)
    assert.equal(await f.read('02-architect/pedidos/statements/01-abrir-pedido.md'), snap02)
    assert.equal(await f.read('03-prototype/src/data/features/criar-pedido.feature'), snap03)
    assert.equal(await f.read('04-infrastructure/infrastructure.md'), snap04)
  } finally {
    await f.cleanup()
  }
})

test('06 CLI e MCP listam e executam ferramentas code_*', async () => {
  const f = await fixture(baseProject())
  try {
    const cli = path.join(pkgRoot, 'bin', 'code.js')
    const mcp = path.join(pkgRoot, 'bin', 'mcp.js')
    const list = spawnSync(process.execPath, [cli, 'tools'], { encoding: 'utf8' })
    assert.equal(list.status, 0, list.stderr)
    const tools = JSON.parse(list.stdout)
    assert.ok(tools.length >= 22)
    assert.ok(tools.some((t) => t.name === 'code_sprint'))

    const input = [
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' }),
      JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/list' }),
      JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'code_status', arguments: {} } }),
    ].join('\n') + '\n'
    const run = spawnSync(process.execPath, [mcp, '--root', f.base], { input, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const responses = new Map(run.stdout.trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.id, r]))
    assert.equal(responses.get(1).result.serverInfo.name, '05-code')
    assert.equal(responses.get(3).result.tools.length, tools.length)
    assert.equal(JSON.parse(responses.get(4).result.content[0].text).existe, false)
  } finally {
    await f.cleanup()
  }
})

test('07 versionamento unificado (lockstep SemVer): VERSION sincroniza manifests em 05-code e gera comandos git tag v<VERSION>', async () => {
  const f = await fixture(baseProject())
  try {
    await f.call('code_scaffold', { projeto: 'loja', versao: '0.1.0' })
    assert.equal((await f.read('05-code/VERSION')).trim(), '0.1.0')

    await f.write('05-code/web/package.json', `${JSON.stringify({ name: 'loja-web', version: '0.1.0' }, null, 2)}\n`)
    await f.write('05-code/worker/Cargo.toml', '[package]\nname = "loja-worker"\nversion = "9.9.9"\n')

    const vFail = await f.call('code_validate')
    assert.equal(vFail.valido, false)
    assert.ok(vFail.erros.some((e) => e.includes('Cargo.toml') && e.includes('diverge')))

    const synced = await f.call('code_versao', { acao: 'sincronizar' })
    assert.equal(synced.sincronizada, true)
    assert.ok((await f.read('05-code/worker/Cargo.toml')).includes('version = "0.1.0"'))

    const bumped = await f.call('code_versao', { acao: 'bump', tipo: 'minor' })
    assert.equal(bumped.versao, '0.2.0')
    assert.equal(bumped.tag, 'v0.2.0')
    assert.ok(bumped.comandosTag.some((c) => c.includes('git tag -a v0.2.0')))
    assert.ok(bumped.comandosTag.some((c) => c.includes('git -C 05-code/core-api tag -a v0.2.0')))
    assert.equal((await f.read('05-code/VERSION')).trim(), '0.2.0')
    assert.equal(JSON.parse(await f.read('05-code/web/package.json')).version, '0.2.0')
    assert.ok((await f.read('05-code/worker/Cargo.toml')).includes('version = "0.2.0"'))

    const vOk = await f.call('code_validate')
    assert.equal(vOk.valido, true, JSON.stringify(vOk.erros))
  } finally {
    await f.cleanup()
  }
})

test('08 code_pr registra branch e PR, devolve comandos gh e marca aplicado/mergeado', async () => {
  const f = await fixture(baseProject())
  try {
    const empty = await f.call('code_pr')
    assert.equal(empty.total, 0)

    const dry = await f.call('code_pr', { acao: 'registrar', branch: 'feat/pedidos', titulo: 'Pedidos', dry_run: true })
    assert.equal(dry.seco, true)
    assert.equal(dry.mudou, true)
    assert.ok(dry.comandos.criar.includes('gh pr create --base main --head feat/pedidos'))
    assert.ok(dry.comandos.criar.includes('--fill'))
    assert.equal(existsSync(path.join(f.base, 'tmp/05-code/prs.json')), false)

    const registered = await f.call('code_pr', { acao: 'registrar', branch: 'feat/pedidos', titulo: 'Pedidos' })
    assert.equal(registered.pr.status, 'aberto')
    assert.ok(registered.comandos.verificar.includes('gh pr view feat/pedidos'))

    const applied = await f.call('code_pr', { acao: 'aplicar', branch: 'feat/pedidos', pr: '42', url: 'https://github.com/org/repo/pull/42' })
    assert.equal(applied.pr.status, 'aplicado')
    assert.equal(applied.pr.pr, '42')
    assert.ok(applied.comandos.aplicar.includes('gh pr merge 42 --merge'))

    const listed = await f.call('code_pr')
    assert.equal(listed.total, 1)
    assert.equal(listed.aplicados, 1)
    assert.equal(listed.pendentes, 0)
    assert.match(await f.read('tmp/05-code/prs.json'), /"branch": "feat\/pedidos"/)
  } finally {
    await f.cleanup()
  }
})
