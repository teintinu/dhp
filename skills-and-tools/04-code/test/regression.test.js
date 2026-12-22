import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { baseProject, fixture } from './helpers.js'

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('01 skill 04-code carrega com source e content string completos', async () => {
  const f = await fixture()
  try {
    const skill = f.toolset.skill('04-code')
    assert.ok(skill)
    assert.equal(typeof skill.source, 'string')
    assert.equal(typeof skill.content, 'string')
    assert.ok(skill.source.includes('Time Scrum'))
    assert.ok(skill.source.includes('alpha'))
  } finally {
    await f.cleanup()
  }
})

test('02 code_scaffold gera infrastructure.md, subprojetos.json, workflows alpha/beta/prod, AGENTS curto e estado Scrum em tmp/', async () => {
  const f = await fixture(baseProject())
  try {
    const dry = await f.call('code_scaffold', { projeto: 'loja', dry_run: true })
    assert.equal(dry.seco, true)
    assert.equal(existsSync(path.join(f.base, '04-code/infrastructure.md')), false)

    const res = await f.call('code_scaffold', { projeto: 'loja' })
    assert.equal(res.mudou, true)
    assert.ok(existsSync(path.join(f.base, '04-code/infrastructure.md')))
    assert.ok(existsSync(path.join(f.base, '04-code/experimentos.md')))
    assert.ok(existsSync(path.join(f.base, '04-code/workflows/deploy-alpha.yml')))
    assert.ok(existsSync(path.join(f.base, '04-code/workflows/promote-beta.yml')))
    assert.ok(existsSync(path.join(f.base, '04-code/workflows/promote-prod.yml')))
    assert.ok(existsSync(path.join(f.base, '04-code/workflows/release-tag.yml')))
    assert.equal(existsSync(path.join(f.base, '04-code/scrum/backlog.json')), false, 'estado Scrum não deve poluir 04-code/ no Git')
    assert.ok(existsSync(path.join(f.base, 'tmp/04-code/scrum/backlog.json')))
    const agents = await f.read('04-code/AGENTS.md')
    assert.ok(agents.trim().split('\n').length <= 20)
  } finally {
    await f.cleanup()
  }
})

const INFRA_PREENCHIDA = `# Infrastructure & Technical Stack — loja

## 0. Opções Avaliadas e Decisão (Sprint 0)

- **NFRs determinantes**: latência < 300ms e custo controlado.
- **Opções comparadas**: Opção A (Bun + Postgres + Cloud Run) vs Opção B (Rust + Fly.io).
- **Opção escolhida**: Opção A (equilíbrio velocidade/custo).

## 1. Subprojetos e Submodules Git

| Subprojeto | Caminho | Linguagem / Stack | Responsabilidade | Comando de build | Comando de teste |
|---|---|---|---|---|---|
| \`core-api\` | \`04-code/core-api\` | TypeScript/Bun | API e BPM | \`node -e "1"\` | \`node -e "0"\` |

## 2. Persistência, Migrations, Eventos e Processos BPM

- **Banco de dados**: PostgreSQL 16
- **Migrations (exclusivas da fase 04)**: Drizzle Kit versionado em \`04-code/core-api/migrations/\`
- **Mensageria / Eventos**: NATS
- **Motor de Processos**: worker BPM interno
`

test('03 revisão contínua de infra trava sprints até /aprovar-infra e reabre quando novos NFRs aumentam complexidade', async () => {
  const f = await fixture(baseProject())
  try {
    await f.call('code_scaffold', { projeto: 'loja' })

    // Antes de preencher infrastructure.md + subprojetos.json e aprovar, code_sprint é bloqueado
    const st0 = await f.call('code_status')
    assert.equal(st0.modo, 'revisao-infra')
    assert.equal(st0.infraestrutura.aprovada, false)
    await assert.rejects(() => f.call('code_sprint', { acao: 'criar', id: 'sprint-01' }), /Revisão de infra pendente/)
    await assert.rejects(() => f.call('code_infra', { acao: 'aprovar' }), /corrija pendências antes/)

    const sub = await f.call('code_subprojetos', {
      acao: 'definir',
      id: 'core-api',
      linguagem: 'TypeScript/Node',
      repositorio: 'https://github.com/org/loja-api.git',
      build: 'node -e "console.log(1)"',
      teste: 'node -e "process.exit(0)"',
      modulos: ['pedidos'],
    })
    assert.equal(sub.total, 1)
    const subList = await f.call('code_subprojetos', { acao: 'listar' })
    assert.ok(subList.comandosSubmodule[0].includes('git submodule add'))

    await f.call('code_write', { arquivo: 'infrastructure.md', conteudo: INFRA_PREENCHIDA })
    const approved = await f.call('code_infra', { acao: 'aprovar' })
    assert.equal(approved.aprovada, true)
    assert.equal(approved.modo, 'autonomo')

    const pendBefore = await f.call('code_pendentes')
    assert.equal(pendBefore.faltam02.total, 2)

    const bl = await f.call('code_backlog', { acao: 'derivar' })
    assert.equal(bl.total, 3) // abrir-pedido + listar-pedidos + gherkin criar-pedido
    assert.ok(bl.arquivo.startsWith('tmp/04-code/scrum/'))

    await f.call('code_sprint', { acao: 'criar', id: 'sprint-01', objetivo: 'MVP pedidos' })
    await f.call('code_tarefa', { id: 't1', titulo: 'Implementar abrir-pedido', papel: 'dev-backend', arquivos: ['04-code/core-api/abrir.js'], status: 'pendente' })
    await f.call('code_tarefa', { id: 't2', titulo: 'Implementar listar-pedidos', papel: 'dev-backend', arquivos: ['04-code/core-api/listar.js'], status: 'pendente' })
    await f.call('code_tarefa', { id: 't3', titulo: 'Testes QA Gherkin', papel: 'qa', arquivos: ['04-code/core-api/abrir.test.js'], dependencias: ['t1', 't2'], status: 'pendente' })

    const planned = await f.call('code_sprint', { acao: 'planejar-ondas', id: 'sprint-01' })
    const sp = planned.sprints[0]
    assert.deepEqual(sp.ondas[0].tarefasParalelas, ['t1', 't2'])
    assert.deepEqual(sp.ondas[1].tarefasParalelas, ['t3'])

    await f.call('code_write_lote', {
      itens: [
        { arquivo: 'core-api/abrir.js', conteudo: '// @arch abrir-pedido\n// @gather criar-pedido\n// @proto criar-pedido\n// @statement\nexport function abrir(repo) { return repo.insert("pedidos", {}) }\n' },
        { arquivo: 'core-api/listar.js', conteudo: '// @arch listar-pedidos\n// @gather criar-pedido\n// @query\nexport function listar(repo) { return repo.find("pedidos") }\n' },
      ],
    })
    const ver = await f.call('code_verificar', { subprojeto: 'core-api' })
    assert.equal(ver.sucesso, true)
    assert.equal(ver.executado, 2)

    await f.call('code_tarefa', { id: 't1', status: 'pronta', dod_ok: true })
    await f.call('code_tarefa', { id: 't2', status: 'pronta', dod_ok: true })
    await f.call('code_tarefa', { id: 't3', status: 'pronta', dod_ok: true })
    const integrated = await f.call('code_sprint', { acao: 'integrar', id: 'sprint-01' })
    assert.equal(integrated.sprints[0].status, 'concluida')
    assert.equal(integrated.sprints[0].integracoes[0].aprovada, true)

    const rast = await f.call('code_rastreabilidade')
    assert.equal(rast.cobertura.arch.percentual, 100)
    const pendAfter = await f.call('code_pendentes')
    assert.equal(pendAfter.faltam02.total, 0)

    // Novo NFR em 01-gather/04-rules/ dispara automaticamente revisão contínua de infra!
    await f.write('01-gather/04-rules/02-offline-24h.md', '# `offline-24h`\n\n> funcionar offline por 24h\n')
    const stScope = await f.call('code_infra', { acao: 'estado' })
    assert.equal(stScope.escopoMudou, true)
    assert.equal(stScope.modo, 'revisao-infra')
    assert.deepEqual(stScope.mudancasDeEscopo.novosNfrs, ['offline-24h'])
    await assert.rejects(() => f.call('code_sprint', { acao: 'criar', id: 'sprint-02' }), /Complexidade\/requisitos mudaram/)

    // Reaprovar confirma infra evoluída/reavaliada para o novo escopo
    await f.call('code_infra', { acao: 'aprovar' })

    // Editar infrastructure.md depois da aprovação também exige reaprovação
    await f.call('code_write', { arquivo: 'infrastructure.md', conteudo: `${INFRA_PREENCHIDA}\n- Nota extra\n` })
    const stDirty = await f.call('code_infra', { acao: 'estado' })
    assert.equal(stDirty.desatualizada, true)
    assert.equal(stDirty.aprovada, false)
    await assert.rejects(() => f.call('code_sprint', { acao: 'criar', id: 'sprint-02' }), /mudou após aprovação/)
  } finally {
    await f.cleanup()
  }
})

test('04 validação detecta query que escreve, referência quebrada agregada, clone, conflito de onda e portão', async () => {
  const f = await fixture(baseProject())
  try {
    await f.call('code_scaffold', { projeto: 'loja' })
    await f.call('code_subprojetos', { acao: 'definir', id: 'core-api', linguagem: 'TS' })
    await f.call('code_write', { arquivo: 'infrastructure.md', conteudo: INFRA_PREENCHIDA })
    await f.call('code_infra', { acao: 'aprovar' })
    await f.call('code_write', { arquivo: 'core-api/a.js', conteudo: '// @arch fantasma\n// @query\nexport function bad(repo) { return repo.insert("x", { a: 1, b: 2 }) }\n' })
    await f.call('code_write', { arquivo: 'core-api/b.js', conteudo: '// @arch fantasma\nexport function bad(repo) { return repo.insert("x", { a: 1, b: 2 }) }\n' })
    await f.call('code_sprint', { acao: 'criar', id: 's1' })
    await f.call('code_tarefa', { id: 'x1', arquivos: ['04-code/core-api/shared.js'], onda: 1 })
    await f.call('code_tarefa', { id: 'x2', arquivos: ['04-code/core-api/shared.js'], onda: 1 })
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

test('05 revisão incremental, marcas inline, todo limpar, meta normalizar e isolamento 01/02/03', async () => {
  const f = await fixture(baseProject())
  try {
    const snap01 = await f.read('01-gather/02-features/01-pedidos/01-criar-pedido.md')
    const snap02 = await f.read('02-architect/pedidos/statements/abrir-pedido.md')
    const snap03 = await f.read('03-prototype/src/data/features/criar-pedido.feature')
    await f.call('code_scaffold', { projeto: 'loja' })
    await f.call('code_write', { arquivo: 'core-api/app.js', conteudo: '// @arch abrir-pedido\nexport const x = 1 // !! revisar tipo\n' })

    const rev = await f.call('code_revisao', { acao: 'iniciar' })
    assert.equal(rev.semMutacao, true)
    assert.ok(existsSync(path.join(f.base, 'tmp/04-code/revisao.json')))

    const marcas = await f.call('code_marca')
    assert.equal(marcas.total, 1)
    await f.call('code_marca', { acao: 'concluir', arquivo: marcas.itens[0].arquivo, linha: marcas.itens[0].linha })
    const after = await f.read('04-code/core-api/app.js')
    assert.ok(after.includes('export const x = 1'))
    assert.equal(after.includes('!! revisar tipo'), false)

    const diffRev = await f.call('code_revisao', { acao: 'diff' })
    assert.ok(diffRev.alterados.includes('04-code/core-api/app.js'))
    await f.call('code_revisao', { acao: 'concluir' })

    await f.call('code_review', { acao: 'registrar', achados: 'item 1\nitem 1\nver `04-code/morto.js:2`', impacto: 'alto' })
    const cleaned = await f.call('code_todo', { acao: 'limpar' })
    assert.ok(cleaned.removidas >= 1)

    await assert.rejects(() => f.call('code_meta', { acao: 'definir' }), /não editáveis/)
    await f.write('04-code/TODO.md', '# TODO\n\n```\nImportância: 4\nPrioridade: 4\n```\n')
    const norm = await f.call('code_meta', { acao: 'normalizar', dry_run: true })
    assert.equal(norm.removidos, 1)
    await f.call('code_meta', { acao: 'normalizar' })
    assert.equal((await f.read('04-code/TODO.md')).includes('Importância: 4'), false)

    assert.equal(await f.read('01-gather/02-features/01-pedidos/01-criar-pedido.md'), snap01)
    assert.equal(await f.read('02-architect/pedidos/statements/abrir-pedido.md'), snap02)
    assert.equal(await f.read('03-prototype/src/data/features/criar-pedido.feature'), snap03)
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
    assert.ok(tools.length >= 24)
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
    assert.equal(responses.get(1).result.serverInfo.name, '04-code')
    assert.equal(responses.get(3).result.tools.length, tools.length)
    assert.equal(JSON.parse(responses.get(4).result.content[0].text).existe, false)
  } finally {
    await f.cleanup()
  }
})

test('07 gerenciamento de versão unificada (lockstep SemVer): VERSION sincroniza package.json, Cargo.toml e subprojetos.json e bloqueia divergência', async () => {
  const f = await fixture(baseProject())
  try {
    await f.call('code_scaffold', { projeto: 'loja', versao: '0.1.0' })
    assert.equal((await f.read('04-code/VERSION')).trim(), '0.1.0')

    // Cria dois subprojetos em linguagens distintas com versões divergentes
    await f.write('04-code/web/package.json', `${JSON.stringify({ name: 'loja-web', version: '0.1.0' }, null, 2)}\n`)
    await f.write('04-code/worker/Cargo.toml', '[package]\nname = "loja-worker"\nversion = "9.9.9"\n')

    // Validação bloqueia divergência
    const vFail = await f.call('code_validate')
    assert.equal(vFail.valido, false)
    assert.ok(vFail.erros.some((e) => e.includes('Cargo.toml') && e.includes('diverge')))

    // Sincronizar corrige divergência
    const synced = await f.call('code_versao', { acao: 'sincronizar' })
    assert.equal(synced.sincronizada, true)
    assert.ok((await f.read('04-code/worker/Cargo.toml')).includes('version = "0.1.0"'))

    // Bump minor (com dry_run e depois real) atualiza todos para a mesma versão
    const dryBump = await f.call('code_versao', { acao: 'bump', tipo: 'minor', dry_run: true })
    assert.equal(dryBump.versao, '0.2.0')
    assert.equal((await f.read('04-code/VERSION')).trim(), '0.1.0')

    const bumped = await f.call('code_versao', { acao: 'bump', tipo: 'minor' })
    assert.equal(bumped.versao, '0.2.0')
    assert.equal(bumped.tag, 'v0.2.0')
    assert.ok(bumped.comandosTag.some((c) => c.includes('git tag -a v0.2.0')))
    assert.equal(bumped.sincronizada, true)
    assert.equal((await f.read('04-code/VERSION')).trim(), '0.2.0')
    assert.equal(JSON.parse(await f.read('04-code/web/package.json')).version, '0.2.0')
    assert.equal(JSON.parse(await f.read('04-code/subprojetos.json')).versao, '0.2.0')
    assert.ok((await f.read('04-code/worker/Cargo.toml')).includes('version = "0.2.0"'))

    // Bump beta e depois prod
    const beta = await f.call('code_versao', { acao: 'bump', tipo: 'beta' })
    assert.equal(beta.versao, '0.2.0-beta.1')
    const prod = await f.call('code_versao', { acao: 'bump', tipo: 'prod' })
    assert.equal(prod.versao, '0.2.0')
    const vOk = await f.call('code_validate')
    assert.equal(vOk.valido, true, JSON.stringify(vOk.erros))
  } finally {
    await f.cleanup()
  }
})
