import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { apply as applyFredPlugin } from '../index.js'

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(pluginRoot, '../..')

async function makeFixture(files = {}) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'dhp-fred-'))
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(base, rel)
    await mkdir(path.dirname(full), { recursive: true })
    await writeFile(full, content, 'utf8')
  }
  const tools = new Map()
  const skills = new Map()
  const ctx = {
    workingDirectory: { get: () => base },
    tools: { register: (t) => tools.set(t.name, t) },
    skills: { register: (s) => skills.set(s.name, s) },
    logger: { warn: () => {} },
  }
  applyFredPlugin(ctx, {})
  return {
    base,
    tools,
    skills,
    async call(name, args = {}) {
      const t = tools.get(name)
      assert.ok(t, `ferramenta ausente: ${name}`)
      return JSON.parse(await t.execute({ ...args, raiz: base }, {}))
    },
    async read(rel) {
      return readFile(path.join(base, rel), 'utf8')
    },
    async cleanup() {
      await rm(base, { recursive: true, force: true })
    },
  }
}

function validGatherFiles() {
  return {
    '01-gather/01-product/01-produto.md': '# Produto Teste\n\n> resolve pedidos de clientes\n\n## para quem\n\n- `cliente`\n\n## o que não é\n\n- ERP genérico\n\n## fora de escopo\n\n- contabilidade\n',
    '01-gather/01-product/02-glossary/01-pedido.md': '# `pedido`\n\n> solicitação registrada de itens\n\n**rótulo.** Pedido\n**definição.** solicitação de itens criada por um cliente.\n**sinônimos.** —\n**especializa.** —\n',
    '01-gather/02-features/01-pedidos/01-pedidos.md': '# Pedidos\n\n> gestão de pedidos\n\n## fora de escopo\n\n- logística internacional\n',
    '01-gather/02-features/01-pedidos/02-criar-pedido.md': '# `criar-pedido`\n\n> cria novo pedido\n\n**história.** `cliente` cria um pedido.\n**quem usa.** `cliente`\n**entra.** itens\n**sai.** pedido registrado\n**bordas.** sem itens bloqueia\n',
    '01-gather/02-features/01-pedidos/03-cancelar-pedido.md': '# `cancelar-pedido`\n\n> cancela pedido aberto\n\n**história.** `cliente` cancela pedido.\n**quem usa.** `cliente`\n**entra.** pedido\n**sai.** pedido cancelado\n**bordas.** já entregue não cancela\n',
    '01-gather/05-domain/01-personas/01-cliente.md': '# `cliente`\n\n> pessoa que compra\n\n**quem é.** comprador recorrente.\n',
    '01-gather/05-domain/04-scenarios/01-cenario-criar.md': '# `cenario-criar`\n\n> cliente cria pedido\n\n**quem.** `cliente`\n**onde.** loja\n**o que acontece.** usa `criar-pedido`.\n**o que se espera.** pedido criado.\n',
    '01-gather/05-domain/05-test-cases/01-caso-criar.md': '## `caso-criar`\n> verifica criação\n\ncenário: `cenario-criar`\nfeature: `criar-pedido`\n\ndado que cliente autenticado\nquando confirma pedido\nentão pedido aparece criado\n',
  }
}

test('01 plugin único Fred registra as 5 skills com source/content strings e ferramentas das 5 fases + pipeline', async () => {
  const f = await makeFixture()
  try {
    assert.deepEqual([...f.skills.keys()].sort(), ['01-gather', '02-architect', '03-prototype', '04-infrastructure', '05-code'])
    for (const skill of f.skills.values()) {
      assert.equal(typeof skill.source, 'string')
      assert.equal(typeof skill.content, 'string')
      assert.ok(skill.source.length > 200)
    }
    assert.ok(f.tools.has('pipeline_status'))
    assert.ok(f.tools.has('pipeline_avancar'))
    assert.ok(f.tools.has('pipeline_retomar'))
    assert.ok(f.tools.has('pipeline_reabrir'))
    assert.ok(f.tools.has('req_status'))
    assert.ok(f.tools.has('arch_pendentes'))
    assert.ok(f.tools.has('arch_ordenar'))
    assert.ok(f.tools.has('proto_scaffold'))
    assert.ok(f.tools.has('infra_aprovar'))
    assert.ok(f.tools.has('code_sprint'))
    assert.ok(f.tools.has('code_pr'))
    assert.match(f.skills.get('05-code').source, /PR criado e aplicado\/mergeado/)
  } finally {
    await f.cleanup()
  }
})

test('02 pipeline começa sempre em 01-gather mesmo existindo pastas 02/03/04/05 e trava escritas fora da fase', async () => {
  const f = await makeFixture({
    ...validGatherFiles(),
    '02-architect/README.md': '# arch\n\n> arch\n',
    '03-prototype/README.md': '# proto\n',
    '04-infrastructure/infrastructure.md': '# infra\n',
    '05-code/README.md': '# code\n',
  })
  try {
    const st = await f.call('pipeline_status')
    assert.equal(st.faseAtual, '01-gather')
    assert.equal(st.modoFase, 'interativo-com-confirmacao')
    // Leitura de outras fases funciona (incluindo *_pendentes)
    const archStatus = await f.call('arch_status')
    assert.equal(archStatus.existe, true)
    const infraPend = await f.call('infra_pendentes')
    assert.ok(typeof infraPend.revisaoNecessaria === 'boolean')
    const protoPend = await f.call('proto_pendentes')
    assert.ok(typeof protoPend.cobertura02 === 'object')
    // Escrita em outras fases é bloqueada pela trava de fase
    await assert.rejects(() => f.call('arch_scaffold'), /trava de fase ativa \(01-gather\)/)
    await assert.rejects(() => f.call('proto_scaffold'), /trava de fase ativa \(01-gather\)/)
    await assert.rejects(() => f.call('infra_scaffold'), /trava de fase ativa \(01-gather\)/)
    await assert.rejects(() => f.call('code_scaffold'), /trava de fase ativa \(01-gather\)/)
  } finally {
    await f.cleanup()
  }
})

test('03 conclusão inválida não avança; ciclo completo 01 → 02 (escopo + prefixo Opção A) → 03 → 04-infrastructure → 05-code funciona', async () => {
  const f = await makeFixture(validGatherFiles())
  try {
    // 1. Marca pendente em 01-gather bloqueia avanço
    await f.call('req_doc_edit', {
      arquivo: '01-product/01-produto.md',
      ancora: 'o que não é',
      operacao: 'replace',
      antigo: '- ERP genérico',
      novo: '- ERP genérico !! conferir com PO',
    })
    const blocked = await f.call('pipeline_avancar')
    assert.equal(blocked.avancou, false)
    assert.equal(blocked.faseAtual, '01-gather')
    assert.ok(blocked.portao.bloqueios.some((b) => b.includes('marca')))

    const marcas = await f.call('req_marca', { acao: 'listar' })
    await f.call('req_marca', { acao: 'concluir', arquivo: marcas.itens[0].arquivo, linha: marcas.itens[0].linha })

    // 2. Avança 01 → 02 com escopo seletivo
    const dryAdv = await f.call('pipeline_avancar', { dry_run: true, escopo: { features: ['criar-pedido'] } })
    assert.equal(dryAdv.avancou, true)
    assert.equal(dryAdv.seco, true)
    assert.equal((await f.call('pipeline_status')).faseAtual, '01-gather')

    const adv12 = await f.call('pipeline_avancar', { escopo: { features: ['criar-pedido'] } })
    assert.equal(adv12.avancou, true)
    assert.equal(adv12.para, '02-architect')
    assert.ok(existsSync(path.join(f.base, '02-architect/README.md')))

    // Escrita em 01-gather agora está bloqueada
    await assert.rejects(() => f.call('req_doc_edit', { arquivo: '01-product/01-produto.md', ancora: 'o que não é', operacao: 'replace', antigo: '- ERP genérico', novo: '- x' }), /trava de fase ativa \(02-architect\)/)

    const pend = await f.call('arch_pendentes')
    assert.equal(pend.escopoAtivo, true)
    assert.equal(pend.resumo.features.total, 1)
    assert.equal(pend.resumo.features.backlogForaDoEscopo, 1)

    await f.call('arch_modules', { acao: 'definir', modulo: 'pedidos', o_que_e: 'gestão de pedidos' })
    await f.call('arch_write_lote', {
      itens: [
        { modulo: 'pedidos', tipo: 'roles', id: 'cliente', conteudo: '# `cliente`\n\n> papel cliente\n\n**features.** `criar-pedido`\n\n## pode\n\n| ação | alvo | onde |\n|---|---|---|\n| executar | `abrir-pedido` | statement |\n\n## referências\n\n- `criar-pedido` — origem\n' },
        { modulo: 'pedidos', tipo: 'entities', id: 'pedido', conteudo: '# `pedido`\n\n> pedido de cliente\n\n**tabela.** pedidos.pedido\n**features.** `criar-pedido`\n\n## campos\n\n| campo | tipo | obrigatório | o que guarda | validação |\n|---|---|---|---|---|\n| `id-do-pedido` | `PedidoId` | sim | id | imutável |\n| `valor-do-pedido` | `moeda` | sim | valor | maior que zero |\n\n## referências\n\n- `criar-pedido` — origem\n' },
        { modulo: 'pedidos', tipo: 'statements', id: 'abrir-pedido', conteudo: '# `abrir-pedido`\n\n> cria pedido\n\n**papéis.** `cliente`\n**recebe.** `valor`\n**devolve.** `PedidoId`\n**escreve em.** `pedido`\n**features.** `criar-pedido`\n\n## entradas\n\n| nome | tipo | obrigatório | o que é | validação |\n|---|---|---|---|---|\n| `valor` | `moeda` | sim | valor | maior que zero |\n\n## efeito\n\nCria o pedido.\n\n## referências\n\n- `pedido` — entidade\n' },
        { modulo: 'pedidos', tipo: 'ui', id: 'tela-pedidos', conteudo: '# `tela-pedidos`\n\n> tela de pedidos\n\n**papéis.** `cliente`\n**features.** `criar-pedido`\n\n## ações\n\n| ação | tipo | alvo | papel |\n|---|---|---|---|\n| abrir | statement | `abrir-pedido` | `cliente` |\n\n## mostra\n\n| bloco | de onde vem | como aparece |\n|---|---|---|\n| pedidos | `pedido` | lista |\n\n## referências\n\n- `abrir-pedido` — ação\n' },
      ],
    })
    // Aplica prefixos numéricos nos 3 níveis (módulo, tipo e arquivo)
    const ord = await f.call('arch_ordenar', { acao: 'aplicar' })
    assert.equal(ord.erros, 0)
    assert.ok(existsSync(path.join(f.base, '02-architect/01-pedidos/03-statements/01-abrir-pedido.md')))
    assert.ok(existsSync(path.join(f.base, '02-architect/01-pedidos/02-ui/01-tela-pedidos.md')))
    assert.ok(existsSync(path.join(f.base, '02-architect/01-pedidos/06-entities/01-pedido.md')))
    assert.ok(existsSync(path.join(f.base, '02-architect/01-pedidos/08-roles/01-cliente.md')))

    // 3. Avança 02 → 03
    const adv23 = await f.call('pipeline_avancar')
    assert.equal(adv23.avancou, true, JSON.stringify(adv23))
    assert.equal(adv23.para, '03-prototype')
    assert.ok(existsSync(path.join(f.base, '03-prototype/src/lib/bpm.ts')))

    // Escrita em 02-architect bloqueada (incluindo arch_refs sem acao="listar" e arch_ordenar aplicar)
    await assert.rejects(() => f.call('arch_modules', { acao: 'definir', modulo: 'novo', o_que_e: 'x' }), /trava de fase ativa \(03-prototype\)/)
    await assert.rejects(() => f.call('arch_refs', { acao: 'gerar' }), /trava de fase ativa \(03-prototype\)/)
    await assert.rejects(() => f.call('arch_refs', { id: 'abrir-pedido' }), /trava de fase ativa \(03-prototype\)/)
    await assert.rejects(() => f.call('arch_ordenar', { acao: 'aplicar' }), /trava de fase ativa \(03-prototype\)/)
    const refsList = await f.call('arch_refs', { acao: 'listar', id: 'abrir-pedido' })
    assert.ok(refsList.total >= 0)

    await f.call('proto_write', {
      tipo: 'screen',
      id: 'tela-pedidos',
      conteudo: '// @arch tela-pedidos abrir-pedido pedido cliente\n// @roles cliente\n// @gather criar-pedido\nexport default function TelaPedidos() { return null }\n',
    })

    // 4. Avança 03 → 04-infrastructure (fase interativa!)
    const adv34 = await f.call('pipeline_avancar')
    assert.equal(adv34.avancou, true, JSON.stringify(adv34))
    assert.equal(adv34.para, '04-infrastructure')
    assert.equal(adv34.modoFase, 'interativo-com-confirmacao')
    assert.ok(existsSync(path.join(f.base, '04-infrastructure/infrastructure.md')))

    // Sem aprovar infra, 04 → 05 é bloqueado
    const blocked45 = await f.call('pipeline_avancar')
    assert.equal(blocked45.avancou, false)

    await f.call('infra_subprojetos', { acao: 'definir', id: 'core-api', linguagem: 'TypeScript/Bun', modulos: ['pedidos'] })
    await f.call('infra_write', {
      arquivo: 'infrastructure.md',
      conteudo: '# Infrastructure — demo\n\n> Bun + Postgres + migrations exclusivas na fase 05-code.\n',
    })
    await f.call('infra_aprovar', { acao: 'aprovar' })

    // 5. Avança 04-infrastructure → 05-code (fase 100% autônoma!)
    const adv45 = await f.call('pipeline_avancar')
    assert.equal(adv45.avancou, true, JSON.stringify(adv45))
    assert.equal(adv45.para, '05-code')
    assert.equal(adv45.modoFase, 'autonomo-scrum-paralelo')
    assert.ok(existsSync(path.join(f.base, '05-code/VERSION')))
    assert.ok(existsSync(path.join(f.base, '05-code/workflows/release-tag.yml')))

    // Escrita em 04-infrastructure agora está bloqueada em 05-code!
    await assert.rejects(() => f.call('infra_subprojetos', { acao: 'definir', id: 'x', linguagem: 'Go' }), /trava de fase ativa \(05-code\)/)

    // Retomada é idempotente na fase atual
    const resumed = await f.call('pipeline_retomar')
    assert.equal(resumed.faseAtual, '05-code')

    // Reabertura explícita volta para 04-infrastructure (revisão contínua!)
    const reopened = await f.call('pipeline_reabrir', { fase: '04-infrastructure', motivo: 'revisão contínua da infra' })
    assert.equal(reopened.reaberto, true)
    assert.equal(reopened.para, '04-infrastructure')
    assert.equal((await f.call('pipeline_status')).faseAtual, '04-infrastructure')
  } finally {
    await f.cleanup()
  }
})

test('04 plugin Antigravity Fred: MCP unificado e hook PreToolUse phase-guard (01-04 protegidas; 05-code bloqueia push direto em main/master)', async () => {
  const f = await makeFixture(validGatherFiles())
  try {
    // 1. MCP unificado de antigravity/fred/bin/mcp.js
    const agyMcp = path.join(repoRoot, 'antigravity', 'fred', 'bin', 'mcp.js')
    const input = [
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'pipeline_status', arguments: {} } }),
    ].join('\n') + '\n'
    const run = spawnSync(process.execPath, [agyMcp, '--root', f.base], { input, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const map = new Map(run.stdout.trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.id, r]))
    assert.equal(map.get(1).result.serverInfo.name, 'fred')
    assert.ok(map.get(2).result.tools.length >= 110)
    assert.equal(JSON.parse(map.get(3).result.content[0].text).faseAtual, '01-gather')

    const guard = path.join(repoRoot, 'antigravity', 'fred', 'scripts', 'phase-guard.mjs')

    // Bloqueia escrita em pasta de outra fase
    const denyWrite = spawnSync(process.execPath, [guard], {
      cwd: f.base,
      input: JSON.stringify({ toolCall: { name: 'write_to_file', args: { TargetFile: path.join(f.base, '02-architect/foo.md') } } }),
      encoding: 'utf8',
    })
    assert.equal(JSON.parse(denyWrite.stdout).decision, 'deny')

    // Nas fases 01-04 (incluindo 04-infrastructure), força confirmação em qualquer git write
    await mkdir(path.join(f.base, 'tmp/pipeline'), { recursive: true })
    for (const phase of ['01-gather', '02-architect', '03-prototype', '04-infrastructure']) {
      await writeFile(path.join(f.base, 'tmp/pipeline/state.json'), JSON.stringify({ faseAtual: phase }), 'utf8')
      const askGit = spawnSync(process.execPath, [guard], {
        cwd: f.base,
        input: JSON.stringify({ toolCall: { name: 'run_command', args: { Cwd: f.base, CommandLine: 'git commit -m "wip"' } } }),
        encoding: 'utf8',
      })
      assert.equal(JSON.parse(askGit.stdout).decision, 'force_ask', phase)
    }

    // Na fase 05-code: permite worktrees/branches/add/commit/tag/push para branch de feature/PR
    await writeFile(path.join(f.base, 'tmp/pipeline/state.json'), JSON.stringify({ faseAtual: '05-code' }), 'utf8')
    for (const command of [
      'git worktree add ../wt -b feat/x',
      'git branch feat/x',
      'git add .',
      'git commit -m "feat: x"',
      'git tag -a v0.1.0 -m "v0.1.0"',
      'git push origin feat/x',
      'git push -u origin sprint-01',
      'git push origin v0.1.0',
      'git push origin --tags',
    ]) {
      const allowed = spawnSync(process.execPath, [guard], {
        cwd: f.base,
        input: JSON.stringify({ toolCall: { name: 'run_command', args: { Cwd: f.base, CommandLine: command } } }),
        encoding: 'utf8',
      })
      assert.equal(JSON.parse(allowed.stdout).decision, 'allow', command)
    }

    // Na fase 05-code: BLOQUEIA (deny) push direto para main/master (sempre PR!)
    for (const blockedCmd of [
      'git push origin main',
      'git push -u origin main',
      'git push origin HEAD:main',
      'git push origin master',
      'git push --force origin refs/heads/main',
      'git push --all',
    ]) {
      const denied = spawnSync(process.execPath, [guard], {
        cwd: f.base,
        input: JSON.stringify({ toolCall: { name: 'run_command', args: { Cwd: f.base, CommandLine: blockedCmd } } }),
        encoding: 'utf8',
      })
      assert.equal(JSON.parse(denied.stdout).decision, 'deny', blockedCmd)
    }

    // HEAD/@ resolvem para o branch atual: em main/master não podem contornar o bloqueio
    spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: f.base, encoding: 'utf8' })
    for (const blockedCmd of ['git push origin HEAD', 'git push origin @', 'git push origin +HEAD']) {
      const denied = spawnSync(process.execPath, [guard], {
        cwd: f.base,
        input: JSON.stringify({ toolCall: { name: 'run_command', args: { Cwd: f.base, CommandLine: blockedCmd } } }),
        encoding: 'utf8',
      })
      assert.equal(JSON.parse(denied.stdout).decision, 'deny', blockedCmd)
    }
    const branchPush = spawnSync(process.execPath, [guard], {
      cwd: f.base,
      input: JSON.stringify({ toolCall: { name: 'run_command', args: { Cwd: f.base, CommandLine: 'git push origin feat/x' } } }),
      encoding: 'utf8',
    })
    assert.equal(JSON.parse(branchPush.stdout).decision, 'allow')
  } finally {
    await f.cleanup()
  }
})
