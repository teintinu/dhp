import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { baseProject, fixture } from './helpers.js'

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('01 skill 03-prototype carrega com source e content string completos', async () => {
  const f = await fixture()
  try {
    const skill = f.toolset.skill('03-prototype')
    assert.ok(skill)
    assert.equal(typeof skill.source, 'string')
    assert.equal(typeof skill.content, 'string')
    assert.ok(skill.source.includes('03-prototype'))
    assert.ok(skill.source.includes('Inspetor de Processos BPM'))
  } finally {
    await f.cleanup()
  }
})

test('02 proto_scaffold cria app Vite+TS+Bun com simulador BPM e AGENTS curto', async () => {
  const f = await fixture(baseProject())
  try {
    const dry = await f.call('proto_scaffold', { projeto: 'loja', dry_run: true })
    assert.equal(dry.seco, true)
    assert.equal(existsSync(path.join(f.base, '03-prototype/package.json')), false)

    const res = await f.call('proto_scaffold', { projeto: 'loja' })
    assert.equal(res.mudou, true)
    assert.ok(existsSync(path.join(f.base, '03-prototype/src/lib/bpm.ts')))
    assert.ok(existsSync(path.join(f.base, '03-prototype/src/views/BpmInspector.tsx')))
    assert.ok(existsSync(path.join(f.base, '03-prototype/src/views/HomeScreen.tsx')))
    const pkg = await f.read('03-prototype/package.json')
    assert.ok(pkg.includes('loja-prototype'))
    assert.equal(pkg.includes('Pequab'), false)
    const agents = await f.read('03-prototype/AGENTS.md')
    assert.ok(agents.trim().split('\n').length <= 20)
  } finally {
    await f.cleanup()
  }
})

test('03 proto_write grava schema TS/arktype, query TS+SQL, statement TS+DML, processo BPM, tela, cenário, Gherkin e bun:test e valida cobertura 02', async () => {
  const f = await fixture(baseProject())
  try {
    await f.call('proto_scaffold', { projeto: 'loja' })
    await f.call('proto_write_lote', {
      itens: [
        {
          tipo: 'type',
          id: 'valor-monetario',
          conteudo: [
            '// @arch pedido',
            "import { type } from 'arktype'",
            "import { defineDomainType } from '../../lib/domain-types'",
            'export default defineDomainType({',
            "  id: 'valor-monetario',",
            "  schema: type('number > 0'),",
            "  parse: (raw: string | number) => Number(String(raw).replace(',', '.')),",
            "  format: (v: number) => `R$ ${v.toFixed(2)}`,",
            '})',
          ].join('\n'),
        },
        {
          tipo: 'schema',
          id: 'pedido',
          conteudo: [
            '// @arch pedido',
            "import { type } from 'arktype'",
            "import { defineSchema, sql } from '../../lib/memory-db'",
            "export const PedidoRow = type({ 'id-do-pedido': 'string', 'valor-do-pedido': 'number > 0' })",
            'export default defineSchema({',
            "  id: 'pedido', table: 'pedido', schema: PedidoRow,",
            '  ddl: sql`CREATE TABLE pedido ("id-do-pedido" TEXT PRIMARY KEY, "valor-do-pedido" REAL NOT NULL)`,',
            '  dml: sql`INSERT INTO pedido ("id-do-pedido", "valor-do-pedido") VALUES (\'seed\', 10)`,',
            '})',
          ].join('\n'),
        },
        {
          tipo: 'statement',
          id: 'abrir-pedido',
          conteudo: [
            '// @arch abrir-pedido pedido',
            '// @gather criar-pedido',
            "import { type } from 'arktype'",
            "import { defineStatement, sql } from '../../lib/memory-db'",
            'export default defineStatement({',
            "  id: 'abrir-pedido',",
            "  input: type({ id: 'string', valor: 'number > 0' }),",
            "  output: type({ id: 'string', valor: 'number' }),",
            '  sql: sql`INSERT INTO pedido ("id-do-pedido", "valor-do-pedido") VALUES ($id, $valor) RETURNING "id-do-pedido" AS id, "valor-do-pedido" AS valor`,',
            '})',
          ].join('\n'),
        },
        {
          tipo: 'query',
          id: 'listar-pedidos',
          conteudo: [
            '// @arch pedido',
            "import { type } from 'arktype'",
            "import { defineQuery, sql } from '../../lib/memory-db'",
            'export default defineQuery({',
            "  id: 'listar-pedidos',",
            '  input: type({}),',
            "  output: type({ id: 'string', valor: 'number' }),",
            '  sql: sql`SELECT "id-do-pedido" AS id, "valor-do-pedido" AS valor FROM pedido ORDER BY "id-do-pedido"`,',
            '})',
          ].join('\n'),
        },
        { tipo: 'role', id: 'cliente', conteudo: 'id: cliente\norigem02: cliente\npode:\n  - processar-pedido\n  - abrir-pedido\n' },
        { tipo: 'process', id: 'processar-pedido', conteudo: 'id: processar-pedido\norigem02: processar-pedido\ngatilho: abrir-pedido\npapeis:\n  - cliente\npassos:\n  - id: inicio\n    statement: abrir-pedido\n' },
        { tipo: 'scenario', id: 'pedido-ok', conteudo: 'id: pedido-ok\nentidade: pedido\nrole: cliente\ndados:\n  id-do-pedido: p1\n  valor-do-pedido: 100\n' },
        { tipo: 'screen', id: 'tela-pedidos', conteudo: '// @arch tela-pedidos processar-pedido abrir-pedido\n// @roles cliente\n// @gather criar-pedido\n// Tela de pedidos\nexport default function TelaPedidos() { return null }\n' },
        { tipo: 'feature', id: 'sem-valor-negativo', conteudo: '@arch:processar-pedido @gather:sem-valor-negativo\nFeature: Impede valor negativo\n  Scenario: Bloqueia\n    Given valor -1\n    Then bloqueia\n' },
        { tipo: 'test', id: 'sem-valor-negativo', conteudo: '// @arch processar-pedido\n// @gather sem-valor-negativo\nimport { describe, expect, test } from "bun:test"\ndescribe("sem-valor-negativo", () => { test("ok", () => expect(1).toBe(1)) })\n' },
      ],
    })
    const v = await f.call('proto_validate', { portao: true })
    assert.equal(v.valido, true, JSON.stringify(v.erros))
    assert.equal(v.cobertura.percentual, 100)
    assert.ok(existsSync(path.join(f.base, '03-prototype/src/lib/domain-types.ts')))
    assert.ok(existsSync(path.join(f.base, '03-prototype/src/lib/memory-db.ts')))
    assert.ok(existsSync(path.join(f.base, '03-prototype/src/data/types/valor-monetario.ts')))
    assert.ok(existsSync(path.join(f.base, '03-prototype/src/data/schema/pedido.ts')))
    assert.ok(existsSync(path.join(f.base, '03-prototype/src/data/queries/listar-pedidos.ts')))
    assert.ok(existsSync(path.join(f.base, '03-prototype/src/data/statements/abrir-pedido.ts')))
    assert.equal(existsSync(path.join(f.base, '03-prototype/src/data/manifest.json')), false, 'manifest.json não deve ser versionado em 03-prototype/')
    assert.ok(existsSync(path.join(f.base, 'tmp/03-prototype/manifest.json')))
    const pend = await f.call('proto_pendentes')
    assert.equal(pend.faltam.total, 0)
    const exp = await f.call('proto_export')
    assert.equal(exp.valido, true)
    assert.ok(existsSync(path.join(f.base, 'tmp/03-prototype/export.json')))
  } finally {
    await f.cleanup()
  }
})

test('04 validação bloqueia .sql solto, migrations, tipo/schema sem arktype, query/statement sem input/output ou violando CQRS, SQL inline na UI e banco persistido', async () => {
  const f = await fixture(baseProject())
  try {
    await f.call('proto_scaffold', { projeto: 'loja' })
    await f.call('proto_write', { tipo: 'screen', id: 'tela-a', conteudo: '// @arch fantasma\n// Resumo igual\nexport default function A() { const q = "SELECT * FROM users"; return q }\n' })
    await f.call('proto_write', { tipo: 'screen', id: 'tela-b', conteudo: '// @arch fantasma\n// @roles cliente\n// Resumo igual\nexport default function B() { const db = new Database("prod.sqlite"); return db }\n' })
    await f.call('proto_write', { tipo: 'type', id: 'tipo-ruim', conteudo: '// @arch pedido\nexport const semArktype = (v: string) => v\n' })
    await f.call('proto_write', { tipo: 'schema', id: 'schema-ruim', conteudo: '// @arch pedido\nexport default { ddl: `ALTER TABLE pedido ADD COLUMN x TEXT` }\n' })
    await f.call('proto_write', { tipo: 'query', id: 'query-escrevendo', conteudo: '// @arch pedido\nexport default { sql: `DELETE FROM pedido` }\n' })
    await f.call('proto_write', { tipo: 'statement', id: 'stmt-so-lendo', conteudo: '// @arch abrir-pedido\nexport default { sql: `SELECT * FROM pedido` }\n' })
    await f.call('proto_write', { tipo: 'scenario', id: 'cen-ruim', conteudo: 'id: cen-ruim\nentidade: pedido\ndados:\n  campo-inexistente: 123\n' })
    await f.write('03-prototype/src/data/queries/legado.sql', 'SELECT 1;\n')
    await f.write('03-prototype/migrations/001_init.ts', 'export const up = () => {}\n')
    const v = await f.call('proto_validate')
    assert.equal(v.valido, false)
    assert.ok(v.erros.filter((e) => e.includes('`fantasma`')).length === 1, 'deve agregar referência quebrada por causa raiz')
    assert.ok(v.erros.some((e) => e.includes('sem papel declarado')))
    assert.ok(v.erros.some((e) => e.includes('campo-inexistente')))
    assert.ok(v.erros.some((e) => e.includes('possível clone')))
    assert.ok(v.erros.some((e) => e.includes('SQL inline')))
    assert.ok(v.erros.some((e) => e.includes('banco persistido')))
    assert.ok(v.erros.some((e) => e.includes('não use arquivos .sql')))
    assert.ok(v.erros.some((e) => e.includes('migrations não pertencem')))
    assert.ok(v.erros.some((e) => e.includes('tipo de domínio') && e.includes('`arktype`')))
    assert.ok(v.erros.some((e) => e.includes('schema em 03-prototype/') && e.includes('`arktype`')))
    assert.ok(v.erros.some((e) => e.includes('ALTER/DROP TABLE')))
    assert.ok(v.erros.some((e) => e.includes('query TypeScript deve declarar explicitamente')))
    assert.ok(v.erros.some((e) => e.includes('query só lê')))
    assert.ok(v.erros.some((e) => e.includes('statement TypeScript deve declarar explicitamente')))
    assert.ok(v.erros.some((e) => e.includes('statement DML precisa conter')))
  } finally {
    await f.cleanup()
  }
})

test('05 revisão incremental por hash, marcas inline, cursor arquivo:linha, todo limpar e meta normalizar', async () => {
  const f = await fixture(baseProject())
  try {
    await f.call('proto_scaffold', { projeto: 'loja' })
    await f.call('proto_write', {
      tipo: 'screen',
      id: 'tela-pedidos',
      conteudo: '// @arch tela-pedidos\n// @roles cliente\n// Título da tela !! revisar cor\n// !! início de linha não é marca\nexport default function T() { return null }\n',
    })
    const revStart = await f.call('proto_revisao', { acao: 'iniciar' })
    assert.equal(revStart.semMutacao, true)
    assert.ok(existsSync(path.join(f.base, 'tmp/03-prototype/revisao.json')))

    const marcas = await f.call('proto_marca')
    assert.equal(marcas.total, 1)
    assert.equal(marcas.itens[0].marca, 'revisar cor')
    await f.call('proto_marca', { acao: 'concluir', arquivo: marcas.itens[0].arquivo, linha: marcas.itens[0].linha })
    const afterTela = await f.read('03-prototype/src/data/screens/tela-pedidos.tsx')
    assert.ok(afterTela.includes('// Título da tela'))
    assert.equal(afterTela.includes('!! revisar cor'), false)

    const revDiff = await f.call('proto_revisao', { acao: 'diff' })
    assert.ok(revDiff.alterados.includes('03-prototype/src/data/screens/tela-pedidos.tsx'))
    await f.call('proto_revisao', { acao: 'concluir' })

    // TODO registrar + limpar duplicata e ref morta
    await f.call('proto_review', { acao: 'registrar', achados: 'ajustar botão\najustar botão\nver `03-prototype/nao-existe.tsx:1`', impacto: 'alto' })
    const todoClean = await f.call('proto_todo', { acao: 'limpar' })
    assert.ok(todoClean.removidas >= 1)

    // Meta não editável + normalizar
    await assert.rejects(() => f.call('proto_meta', { acao: 'definir' }), /não editáveis/)
    await f.write('03-prototype/TODO.md', '# TODO\n\n```\nImportância: 5\nPrioridade: 5\n```\n')
    const normDry = await f.call('proto_meta', { acao: 'normalizar', dry_run: true })
    assert.equal(normDry.removidos, 1)
    assert.ok((await f.read('03-prototype/TODO.md')).includes('Importância: 5'))
    await f.call('proto_meta', { acao: 'normalizar' })
    assert.equal((await f.read('03-prototype/TODO.md')).includes('Importância: 5'), false)
  } finally {
    await f.cleanup()
  }
})

test('06 portão falha apenas quando cobertura piora e 01/02 permanecem intocados', async () => {
  const f = await fixture(baseProject())
  try {
    const before01 = await f.read('01-gather/02-features/01-pedidos/01-criar-pedido.md')
    const before02 = await f.read('02-architect/pedidos/ui/tela-pedidos.md')
    await f.call('proto_scaffold', { projeto: 'loja' })
    await f.call('proto_write', { tipo: 'screen', id: 'tela-pedidos', conteudo: '// @arch tela-pedidos processar-pedido abrir-pedido pedido cliente\n// @roles cliente\nexport default function T() { return null }\n' })
    const p1 = await f.call('proto_validate', { portao: true })
    assert.equal(p1.portao.ok, true)
    await f.call('proto_patch', { arquivo: 'src/data/screens/tela-pedidos.tsx', de: 'processar-pedido abrir-pedido pedido', para: '' })
    const p2 = await f.call('proto_validate', { portao: true })
    assert.equal(p2.portao.ok, false)
    assert.equal(await f.read('01-gather/02-features/01-pedidos/01-criar-pedido.md'), before01)
    assert.equal(await f.read('02-architect/pedidos/ui/tela-pedidos.md'), before02)
  } finally {
    await f.cleanup()
  }
})

test('07 CLI e MCP listam e executam ferramentas proto_*', async () => {
  const f = await fixture(baseProject())
  try {
    const cli = path.join(pkgRoot, 'bin', 'prototype.js')
    const mcp = path.join(pkgRoot, 'bin', 'mcp.js')
    const list = spawnSync(process.execPath, [cli, 'tools'], { encoding: 'utf8' })
    assert.equal(list.status, 0, list.stderr)
    const tools = JSON.parse(list.stdout)
    assert.ok(tools.length >= 20)
    assert.ok(tools.some((t) => t.name === 'proto_status'))

    const input = [
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' }),
      JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/list' }),
      JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'proto_status', arguments: {} } }),
    ].join('\n') + '\n'
    const run = spawnSync(process.execPath, [mcp, '--root', f.base], { input, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const responses = new Map(run.stdout.trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.id, r]))
    assert.equal(responses.get(1).result.serverInfo.name, '03-prototype')
    assert.equal(responses.get(3).result.tools.length, tools.length)
    assert.equal(JSON.parse(responses.get(4).result.content[0].text).existe, false)
  } finally {
    await f.cleanup()
  }
})
