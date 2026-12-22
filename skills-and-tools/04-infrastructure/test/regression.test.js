import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { baseProject, fixture } from './helpers.js'

const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('01 skill carrega com source string e devolve texto completo', async () => {
  const f = await fixture(baseProject())
  try {
    assert.equal(typeof f.toolset.skill.source, 'string')
    assert.ok(f.toolset.skill.source.includes('04-infrastructure'))
    assert.ok(f.toolset.skill.source.includes('/aprovar-infra'))
  } finally {
    await f.cleanup()
  }
})

test('02 scaffold, subprojetos, validação, cobertura de NFRs e revisão contínua quando escopo cresce', async () => {
  const f = await fixture(baseProject())
  try {
    const sc = await f.call('infra_scaffold', { projeto: 'demo' })
    assert.equal(sc.mudou, true)
    assert.ok(existsSync(path.join(f.base, '04-infrastructure/infrastructure.md')))
    assert.ok(existsSync(path.join(f.base, '04-infrastructure/subprojetos.json')))
    assert.ok(existsSync(path.join(f.base, '04-infrastructure/experimentos.md')))

    // Antes de preencher infrastructure.md e subprojetos.json, não aprova
    await assert.rejects(() => f.call('infra_aprovar', { acao: 'aprovar' }), /pendências/)

    await f.call('infra_subprojetos', {
      acao: 'definir',
      id: 'core-api',
      linguagem: 'TypeScript/Bun',
      repositorio: 'https://github.com/org/core-api.git',
      build: 'bun run build',
      teste: 'bun test',
      modulos: ['pedidos'],
    })
    await f.call('infra_write', {
      arquivo: 'infrastructure.md',
      conteudo: '# Infrastructure — demo\n\n> stack aprovada atendendo `latencia-p95` (@gather latencia-p95 e @arch processar-pedido).\n\n- Opção escolhida: Bun + Postgres + migrations na fase 05-code.\n',
    })

    const pend = await f.call('infra_pendentes')
    assert.equal(pend.modulosPendentes.length, 0)
    assert.equal(pend.nfrsPendentes.length, 0)

    const val = await f.call('infra_validate')
    assert.equal(val.totalErros, 0)

    const approved = await f.call('infra_aprovar', { acao: 'aprovar' })
    assert.equal(approved.aprovada, true)
    assert.equal(approved.escopoMudou, false)

    // Simula crescimento de requisitos: novo NFR em 01-gather/04-rules/ dispara revisão contínua
    await f.write('01-gather/04-rules/02-escala-100k.md', '# `escala-100k`\n\n> suportar 100k usuários simultâneos\n')
    const stAfter = await f.call('infra_status')
    assert.equal(stAfter.aprovacao.escopoMudou, true)
    assert.equal(stAfter.aprovacao.aprovada, false)
    assert.equal(stAfter.aprovacao.revisaoNecessaria, true)
  } finally {
    await f.cleanup()
  }
})

test('03 revisão incremental, marcas inline, TODO limpar, meta normalizar e bloqueio fora de 04-infrastructure', async () => {
  const f = await fixture(baseProject())
  try {
    await f.call('infra_scaffold', { projeto: 'demo' })
    await f.call('infra_write', {
      arquivo: 'decisions/01-db.md',
      conteudo: '# Decisão Banco\n\n> Importância: 1 Prioridade: 2\n\nUsar Postgres !! validar custo mensal\n',
    })

    const rev0 = await f.call('infra_revisao', { acao: 'iniciar' })
    assert.equal(rev0.iniciada, true)
    assert.ok(existsSync(path.join(f.base, 'tmp/04-infrastructure/revisao.json')))

    const marcas = await f.call('infra_marca', { acao: 'listar' })
    assert.equal(marcas.total, 1)
    const doneMarca = await f.call('infra_marca', { acao: 'concluir', arquivo: 'decisions/01-db.md', linha: 5 })
    assert.equal(doneMarca.mudou, true)
    const afterText = await f.read('04-infrastructure/decisions/01-db.md')
    assert.match(afterText, /Usar Postgres/)
    assert.doesNotMatch(afterText, /!!/)

    const normDry = await f.call('infra_meta', { acao: 'normalizar', dry_run: true })
    assert.equal(normDry.total, 1)
    await f.call('infra_meta', { acao: 'normalizar' })
    assert.doesNotMatch(await f.read('04-infrastructure/decisions/01-db.md'), /Prioridade/)

    await f.call('infra_review', { acao: 'registrar', achados: 'Checar backup\nChecar backup', impacto: 'alto' })
    const cleaned = await f.call('infra_todo', { acao: 'limpar' })
    assert.equal(cleaned.removidos, 0)

    const diffRev = await f.call('infra_revisao', { acao: 'diff' })
    assert.ok(diffRev.alterados.includes('04-infrastructure/decisions/01-db.md'))

    await assert.rejects(() => f.call('infra_write', { arquivo: '../01-gather/x.md', conteudo: 'x' }), /bloqueada/)
  } finally {
    await f.cleanup()
  }
})

test('04 portão de cobertura falha apenas quando cobertura piora', async () => {
  const f = await fixture(baseProject())
  try {
    await f.call('infra_scaffold', { projeto: 'demo' })
    await f.call('infra_subprojetos', { acao: 'definir', id: 'api', linguagem: 'Bun', modulos: ['pedidos'] })
    await f.call('infra_write', { arquivo: 'infrastructure.md', conteudo: '# Infra\n\nAtende `latencia-p95`.\n' })
    const g1 = await f.call('infra_validate', { portao: true })
    assert.equal(g1.portao.passou, true)

    await f.call('infra_subprojetos', { acao: 'remover', id: 'api' })
    await assert.rejects(() => f.call('infra_validate', { portao: true }), /portão de cobertura falhou/)
  } finally {
    await f.cleanup()
  }
})

test('05 CLI e MCP funcionam e infra_ajuda gera AGENTS.md curto', async () => {
  const f = await fixture(baseProject())
  try {
    const ajuda = await f.call('infra_ajuda', { gravar: true })
    assert.ok(ajuda.linhas <= 20)

    const cli = path.join(source, 'bin/infra.js')
    const list = spawnSync(process.execPath, [cli, 'tools', '--root', f.base], { encoding: 'utf8' })
    assert.equal(list.status, 0, list.stderr)
    const tools = JSON.parse(list.stdout)
    assert.ok(tools.some((t) => t.name === 'infra_aprovar'))

    const child = spawn(process.execPath, [path.join(source, 'bin/mcp.js'), '--root', f.base], { stdio: ['pipe', 'pipe', 'pipe'] })
    const replies = []
    let buf = ''
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timeout')), 4000)
      child.stdout.on('data', (chunk) => {
        buf += chunk
        for (let at = buf.indexOf('\n'); at >= 0; at = buf.indexOf('\n')) {
          const line = buf.slice(0, at)
          buf = buf.slice(at + 1)
          if (line.trim()) replies.push(JSON.parse(line))
          if (replies.length === 3) { clearTimeout(t); resolve() }
        }
      })
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })}\n`)
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })}\n`)
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'infra_status', arguments: {} } })}\n`)
    })
    child.kill()
    assert.equal(replies[0].result.serverInfo.name, '04-infrastructure')
    assert.equal(replies[1].result.tools.length, tools.length)
  } finally {
    await f.cleanup()
  }
})
