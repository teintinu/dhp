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

test('01 plugin único Fred registra as 4 skills com source/content strings e ferramentas das 4 fases + pipeline', async () => {
  const f = await makeFixture()
  try {
    assert.deepEqual([...f.skills.keys()].sort(), ['01-gather', '02-architect', '03-prototype', '04-code'])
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
    assert.ok(f.tools.has('proto_scaffold'))
    assert.ok(f.tools.has('code_sprint'))
    assert.match(f.skills.get('04-code').source, /PR criado e aplicado\/mergeado/)
  } finally {
    await f.cleanup()
  }
})

test('02 pipeline começa sempre em 01-gather mesmo existindo pastas 02/03/04 e trava escritas fora da fase', async () => {
  const f = await makeFixture({
    ...validGatherFiles(),
    '02-architect/README.md': '# arch\n\n> arch\n',
    '03-prototype/README.md': '# proto\n',
    '04-code/README.md': '# code\n',
  })
  try {
    const st = await f.call('pipeline_status')
    assert.equal(st.faseAtual, '01-gather')
    assert.equal(st.modoFase, 'interativo-com-confirmacao')
    // Leitura de outras fases funciona
    const archStatus = await f.call('arch_status')
    assert.equal(archStatus.existe, true)
    // Escrita em outras fases é bloqueada pela trava de fase
    await assert.rejects(() => f.call('arch_scaffold'), /trava de fase ativa \(01-gather\)/)
    await assert.rejects(() => f.call('proto_scaffold'), /trava de fase ativa \(01-gather\)/)
    await assert.rejects(() => f.call('code_scaffold'), /trava de fase ativa \(01-gather\)/)
  } finally {
    await f.cleanup()
  }
})

test('03 conclusão inválida não avança; ciclo completo 01 → 02 (com escopo seletivo) → 03 → 04 funciona e mantém fases anteriores intocadas', async () => {
  const f = await makeFixture(validGatherFiles())
  try {
    // 1. Adiciona marca pendente em 01-gather -> bloqueia avanço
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

    // Conclui marca -> portão fica verde
    const marcas = await f.call('req_marca', { acao: 'listar' })
    await f.call('req_marca', { acao: 'concluir', arquivo: marcas.itens[0].arquivo, linha: marcas.itens[0].linha })

    // 2. Avança 01 → 02 com escopo seletivo apenas para `criar-pedido`
    const dryAdv = await f.call('pipeline_avancar', { dry_run: true, escopo: { features: ['criar-pedido'] } })
    assert.equal(dryAdv.avancou, true)
    assert.equal(dryAdv.seco, true)
    assert.equal((await f.call('pipeline_status')).faseAtual, '01-gather')

    const adv12 = await f.call('pipeline_avancar', { escopo: { features: ['criar-pedido'] } })
    assert.equal(adv12.avancou, true)
    assert.equal(adv12.para, '02-architect')
    assert.ok(existsSync(path.join(f.base, '02-architect/README.md')))

    // Escrita em 01-gather agora está bloqueada!
    await assert.rejects(() => f.call('req_doc_edit', { arquivo: '01-product/01-produto.md', ancora: 'o que não é', operacao: 'replace', antigo: '- ERP genérico', novo: '- x' }), /trava de fase ativa \(02-architect\)/)

    // Escopo seletivo aplicado em 02-architect: `cancelar-pedido` está no backlog fora do escopo!
    const pend = await f.call('arch_pendentes')
    assert.equal(pend.escopoAtivo, true)
    assert.equal(pend.resumo.features.total, 1)
    assert.equal(pend.resumo.features.backlogForaDoEscopo, 1)

    // Cria módulo e artefatos mínimos válidos em 02-architect
    await f.call('arch_modules', { acao: 'definir', modulo: 'pedidos', o_que_e: 'gestão de pedidos' })
    await f.call('arch_write_lote', {
      itens: [
        { modulo: 'pedidos', tipo: 'roles', id: 'cliente', conteudo: '# `cliente`\n\n> papel cliente\n\n**features.** `criar-pedido`\n\n## pode\n\n| ação | alvo | onde |\n|---|---|---|\n| executar | `abrir-pedido` | statement |\n\n## referências\n\n- `criar-pedido` — origem\n' },
        { modulo: 'pedidos', tipo: 'entities', id: 'pedido', conteudo: '# `pedido`\n\n> pedido de cliente\n\n**tabela.** pedidos.pedido\n**features.** `criar-pedido`\n\n## campos\n\n| campo | tipo | obrigatório | o que guarda | validação |\n|---|---|---|---|---|\n| `id-do-pedido` | `PedidoId` | sim | id | imutável |\n| `valor-do-pedido` | `moeda` | sim | valor | maior que zero |\n\n## referências\n\n- `criar-pedido` — origem\n' },
        { modulo: 'pedidos', tipo: 'statements', id: 'abrir-pedido', conteudo: '# `abrir-pedido`\n\n> cria pedido\n\n**papéis.** `cliente`\n**recebe.** `valor`\n**devolve.** `PedidoId`\n**escreve em.** `pedido`\n**features.** `criar-pedido`\n\n## entradas\n\n| nome | tipo | obrigatório | o que é | validação |\n|---|---|---|---|---|\n| `valor` | `moeda` | sim | valor | maior que zero |\n\n## efeito\n\nCria o pedido.\n\n## referências\n\n- `pedido` — entidade\n' },
        { modulo: 'pedidos', tipo: 'ui', id: 'tela-pedidos', conteudo: '# `tela-pedidos`\n\n> tela de pedidos\n\n**papéis.** `cliente`\n**features.** `criar-pedido`\n\n## ações\n\n| ação | tipo | alvo | papel |\n|---|---|---|---|\n| abrir | statement | `abrir-pedido` | `cliente` |\n\n## mostra\n\n| bloco | de onde vem | como aparece |\n|---|---|---|\n| pedidos | `pedido` | lista |\n\n## referências\n\n- `abrir-pedido` — ação\n' },
      ],
    })

    // 3. Avança 02 → 03
    const v02 = await f.call('arch_validate')
    assert.deepEqual(v02.erros, [])
    const adv23 = await f.call('pipeline_avancar')
    assert.equal(adv23.avancou, true, JSON.stringify(adv23))
    assert.equal(adv23.para, '03-prototype')
    assert.ok(existsSync(path.join(f.base, '03-prototype/src/lib/bpm.ts')))

    // Escrita em 02-architect agora está bloqueada, inclusive via ferramenta híbrida arch_refs!
    await assert.rejects(() => f.call('arch_modules', { acao: 'definir', modulo: 'novo', o_que_e: 'x' }), /trava de fase ativa \(03-prototype\)/)
    await assert.rejects(() => f.call('arch_refs', { acao: 'gerar' }), /trava de fase ativa \(03-prototype\)/)
    const refsList = await f.call('arch_refs', { acao: 'listar', id: 'abrir-pedido' })
    assert.ok(refsList.total >= 0)

    // Prototipa tela e teste em 03-prototype
    await f.call('proto_write', {
      tipo: 'screen',
      id: 'tela-pedidos',
      conteudo: '// @arch tela-pedidos abrir-pedido pedido cliente\n// @roles cliente\n// @gather criar-pedido\nexport default function TelaPedidos() { return null }\n',
    })

    // 4. Avança 03 → 04
    const adv34 = await f.call('pipeline_avancar')
    assert.equal(adv34.avancou, true, JSON.stringify(adv34))
    assert.equal(adv34.para, '04-code')
    assert.equal(adv34.modoFase, 'autonomo-scrum-paralelo')
    assert.ok(existsSync(path.join(f.base, '04-code/infrastructure.md')))

    // Retomada é idempotente na fase atual
    const resumed = await f.call('pipeline_retomar')
    assert.equal(resumed.faseAtual, '04-code')

    // Reabertura explícita volta para 01-gather
    const reopened = await f.call('pipeline_reabrir', { fase: '01-gather', motivo: 'evolução v2' })
    assert.equal(reopened.reaberto, true)
    assert.equal(reopened.para, '01-gather')
    assert.equal((await f.call('pipeline_status')).faseAtual, '01-gather')
  } finally {
    await f.cleanup()
  }
})

test('04 plugin Antigravity Fred: MCP unificado e hook PreToolUse phase-guard funcionam', async () => {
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
    assert.ok(map.get(2).result.tools.length >= 90)
    assert.equal(JSON.parse(map.get(3).result.content[0].text).faseAtual, '01-gather')

    // 2. Hook phase-guard bloqueia escrita fora da fase ativa e força confirmação para git push em 01-gather
    const guard = path.join(repoRoot, 'antigravity', 'fred', 'scripts', 'phase-guard.mjs')
    const denyWrite = spawnSync(process.execPath, [guard], {
      cwd: f.base,
      input: JSON.stringify({ toolCall: { name: 'write_to_file', args: { TargetFile: path.join(f.base, '02-architect/foo.md') } } }),
      encoding: 'utf8',
    })
    assert.equal(JSON.parse(denyWrite.stdout).decision, 'deny')

    const askGit = spawnSync(process.execPath, [guard], {
      cwd: f.base,
      input: JSON.stringify({ toolCall: { name: 'run_command', args: { Cwd: f.base, CommandLine: 'git push origin main' } } }),
      encoding: 'utf8',
    })
    assert.equal(JSON.parse(askGit.stdout).decision, 'force_ask')

    // Na fase 04-code o time é independente: libera worktrees/branches e git add/commit/push/tag
    await mkdir(path.join(f.base, 'tmp/pipeline'), { recursive: true })
    await writeFile(path.join(f.base, 'tmp/pipeline/state.json'), JSON.stringify({ faseAtual: '04-code' }), 'utf8')
    for (const command of [
      'git worktree add ../wt -b feat/x',
      'git branch feat/x',
      'git add .',
      'git commit -m "feat: x"',
      'git tag -a v0.1.0 -m "v0.1.0"',
      'git push origin alpha',
    ]) {
      const allowed = spawnSync(process.execPath, [guard], {
        cwd: f.base,
        input: JSON.stringify({ toolCall: { name: 'run_command', args: { Cwd: f.base, CommandLine: command } } }),
        encoding: 'utf8',
      })
      assert.equal(JSON.parse(allowed.stdout).decision, 'allow', command)
    }

    // Mesmo antes de aprovar infra, a fase 04 não recebe force_ask de Git
    const allowGit04NoInfra = spawnSync(process.execPath, [guard], {
      cwd: f.base,
      input: JSON.stringify({ toolCall: { name: 'run_command', args: { Cwd: f.base, CommandLine: 'git push origin main' } } }),
      encoding: 'utf8',
    })
    assert.equal(JSON.parse(allowGit04NoInfra.stdout).decision, 'allow')

    // O hook continua exigindo confirmação nas fases interativas
    await writeFile(path.join(f.base, 'tmp/pipeline/state.json'), JSON.stringify({ faseAtual: '03-prototype' }), 'utf8')
    const askGit03 = spawnSync(process.execPath, [guard], {
      cwd: f.base,
      input: JSON.stringify({ toolCall: { name: 'run_command', args: { Cwd: f.base, CommandLine: 'git commit -m x' } } }),
      encoding: 'utf8',
    })
    assert.equal(JSON.parse(askGit03.stdout).decision, 'force_ask')
  } finally {
    await f.cleanup()
  }
})
