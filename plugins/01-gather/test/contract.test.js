import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './helpers.js'
import { apply } from '../index.js'

const META = '> Importância: 1 Prioridade: 1'

test('skill registra source string e carrega o texto completo', () => {
  let registered
  const ctx = {
    tools: { register: () => {} },
    skills: { register: (value) => { registered = value } },
    workingDirectory: { get: () => process.cwd() },
    logger: { warn: () => {} },
  }
  apply(ctx, {})
  assert.equal(typeof registered.source, 'string')
  assert.ok(registered.source.length > 1000)
  assert.match(registered.source, /criteria\//)
})

test('diagnóstico nunca corta lista em silêncio: total, cursor e aviso', async () => {
  const cards = []
  for (let i = 0; i < 80; i++) cards.push(`## \`f-${i}\`\n> feature ${i}\n${META}\n\n**história.** h\n**quem usa.** u\n**entra.** e\n**sai.** s\n`)
  const repo = await fixture({ 'features/a/f.md': `# f\n\n> f\n\n${cards.join('\n')}` })
  try {
    const result = await repo.call('req_review', { acao: 'diagnostico', detalhe: 'completo' })
    assert.equal(result.truncado, true)
    assert.ok(result.avisoTruncamento)
    const first = Object.values(result.truncamento)[0]
    assert.ok(first.total > first.exibidos)
    assert.equal(first.cursor, first.exibidos)
    assert.ok(first.aviso)
    assert.ok(JSON.stringify(result).length < 32000)
  } finally {
    await repo.cleanup()
  }
})

test('registrar normaliza sufixo de impacto e não duplica', async () => {
  const repo = await fixture({ 'features/a/f.md': `# f\n\n> f\n\n## \`x\`\n> x\n${META}\n\n**história.** h\n**sai.** s\n` })
  try {
    await repo.call('req_review', { acao: 'registrar', achados: ['corrigir x — impacto: baixo — impacto: alto'], impacto: 'médio' })
    let text = await repo.read('TODO.md')
    assert.match(text, /corrigir x — impacto: médio\./)
    assert.doesNotMatch(text, /— impacto: baixo|— impacto: alto|impacto: médio — impacto/)

    await repo.call('req_review', { acao: 'registrar', achados: ['corrigir x — impacto: baixo'], impacto: 'médio' })
    text = await repo.read('TODO.md')
    assert.equal((text.match(/corrigir x/g) ?? []).length, 1)
  } finally {
    await repo.cleanup()
  }
})

test('req_revisao não muta documento, usa tmp/01-gather/revisao.json e diff só do alterado', async () => {
  const repo = await fixture({ 'features/a/f.md': `# f\n\n> f\n\n## \`x\`\n> x\n${META}\n\n**história.** h\n` })
  try {
    const before = await repo.read('features/a/f.md')
    await repo.call('req_revisao', { acao: 'iniciar' })
    assert.equal(await repo.read('features/a/f.md'), before)
    const state = JSON.parse(await repo.read('tmp/01-gather/revisao.json'))
    assert.equal(typeof state.arquivos['features/a/f.md'], 'string')

    await repo.write('features/a/f.md', before.replace('> x', '> x2'))
    const diff = await repo.call('req_revisao', { acao: 'diff' })
    assert.deepEqual(diff.alterados.map(item => item.arquivo), ['features/a/f.md'])
    assert.ok(diff.semAlteracao.length === 0)
  } finally {
    await repo.cleanup()
  }
})

test('mapa é derivado, sem fontes, e req_map_row recusa documento', async () => {
  const repo = await fixture({
    'features/a/f.md': `# a\n\n> a\n\n## \`x\`\n> x\n${META}\n\n**história.** h\n**quem usa.** \`maria\`\n**flags.** \`offline\`\n**depende de.** \`y\`\n\n## \`y\`\n> y\n${META}\n\n**história.** h\n`,
    'features/a/i.md': '# i\n\n> i\n\n# `integracao-provedor`\n\n> i\n\n## descrição\n\nd\n\n## url\n\n- https://example.com\n\n## pricing\n\np\n\n## licenciamento\n\nl\n\n## features relacionadas\n\n- `x`\n\n**camada.** ambos\n',
  })
  try {
    const map = await repo.call('req_mapa', { familia: 'a' })
    assert.doesNotMatch(map.mapa, /fontes/)
    assert.match(map.mapa, /`x` \| `maria` \| `offline` \| `y`/)
    assert.deepEqual(map.provedores.x, ['integracao-provedor'])
    const wrote = await repo.call('req_mapa', { familia: 'a', gravar: true })
    assert.equal(wrote.arquivo, 'tmp/01-gather/MAP.md')
    assert.equal(await repo.exists('tmp/01-gather/MAP.md'), true)
    await assert.rejects(repo.call('req_map_row', { operacao: 'set', id: 'x', arquivo: 'features/a/f.md', campo: 'quem', valor: 'joao' }), /derivado/)
  } finally {
    await repo.cleanup()
  }
})

test('criterion, rule, journey e term são tipos próprios com validação', async () => {
  const repo = await fixture({
    'criteria/c.md': '# c\n\n> c\n\n## `mais-barato`\n> decide\n\n**o que decide.** custo\n**entradas consideradas.** preço\n**resultado.** ordena\n',
    'rules/r.md': '# r\n\n> r\n\n## `sem-ad`\n> sem anúncio\n\n**enunciado.** sem SDK de advertising\n**escopo.** produto\n**origem.** decisão\n**como verificar.** revisar\n',
    'product/produto.md': '# p\n\n> p\n\nO produto inclui SDK de advertising.\n',
    'domain/journeys/j.md': '# j\n\n> j\n\n## `sair-de-casa`\n> jornada\n\n**objetivo.** chegar\n**começa onde.** casa\n**termina onde.** destino\n**cenários.** `c`\n**o que faria a pessoa desistir.** trânsito\n',
    'product/glossary.md': '# g\n\n> g\n\n## `condutor`\n> quem conduz\n\n**rótulo.** condutor\n**definição.** quem conduz\n**sinônimos.** motorista\n**especializa.** —\n',
    'features/a/f.md': `# a\n\n> a\n\n## \`x\`\n> x\n${META}\n\n**história.** h\n**quem usa.** \`condutor\`\n**entra.** e\n**sai.** s\n**bordas.** motorista\n**usa critério.** \`mais-barato\`\n`,
    'domain/personas/p.md': '# p\n\n> p\n\n## `maria`\n> maria\n\n**quem é.** condutora\n',
    'domain/scenarios/s.md': '# s\n\n> s\n\n## `c`\n> c\n\n**quem.** `maria`\n**onde.** rua\n**o que acontece.** algo\n**o que se espera.** nada\n**features.** `x`\n**deriva de.** —\n',
  })
  try {
    const v = await repo.call('req_validate')
    assert.equal(v.erros.length, 0)
    assert.ok(v.avisos.some(item => /contradita/.test(item)))
    assert.ok(v.avisos.some(item => /normalizar "motorista"/.test(item)))
    assert.ok(v.cobertura.porFamilia['features/a'])
  } finally {
    await repo.cleanup()
  }
})

test('clone por resumo e prioridade é erro com irmão citado', async () => {
  const repo = await fixture({
    'features/a/f.md': `# a\n\n> a\n\n## \`x\`\n> evitar pedágio\n${META}\n\n**história.** h\n\n## \`y\`\n> evitar pedágio\n${META}\n\n**história.** h\n`,
  })
  try {
    const v = await repo.call('req_validate')
    assert.ok(v.erros.some(item => /possível clone de `x`.*variacao-de.*merge/.test(item)))
  } finally {
    await repo.cleanup()
  }
})

test('req_meta normaliza tipos sem peso e aceita dry_run', async () => {
  const repo = await fixture({
    'domain/personas/p.md': '# p\n\n> p\n\n## `maria`\n> maria\n> Importância: 2 Prioridade: 3\n\n**quem é.** motorista\n',
    'features/a/f.md': `# a\n\n> a\n\n## \`x\`\n> x\n${META}\n\n**história.** h\n`,
  })
  try {
    const dry = await repo.call('req_meta', { acao: 'normalizar', dry_run: true })
    assert.equal(dry.dry_run, true)
    assert.match(await repo.read('domain/personas/p.md'), /Importância/)
    const real = await repo.call('req_meta', { acao: 'normalizar' })
    assert.ok(real.relatorio.some(item => item.arquivo === 'domain/personas/p.md'))
    assert.doesNotMatch(await repo.read('domain/personas/p.md'), /Importância/)
    await assert.rejects(repo.call('req_meta', { acao: 'definir', arquivo: 'domain/personas/p.md', id: 'maria', prioridade: 2 }), /derivado|não pode ser escrito/)
  } finally {
    await repo.cleanup()
  }
})

test('identificadores fica em tmp e só tem colunas de peso nos tipos com peso', async () => {
  const repo = await fixture({
    'features/a/f.md': `# a\n\n> a\n\n## \`x\`\n> x\n${META}\n\n**história.** h\n`,
    'criteria/c.md': '# c\n\n> c\n\n## `c`\n> c\n\n**o que decide.** custo\n',
  })
  try {
    const out = await repo.call('req_identificadores')
    assert.equal(out.arquivo, 'tmp/01-gather/tmp-revisao.txt')
    const text = await repo.read('tmp/01-gather/tmp-revisao.txt')
    assert.match(text, /## Identificadores com peso/)
    assert.match(text, /## Identificadores sem peso/)
    const derived = text.split('## Identificadores sem peso')[1]
    assert.doesNotMatch(derived, /importancia,prioridade/)
  } finally {
    await repo.cleanup()
  }
})

test('req_ajuda grava AGENTS curto, sem índice, e README vira erro', async () => {
  const repo = await fixture({ 'features/a/f.md': `# a\n\n> a\n\n## \`x\`\n> x\n${META}\n\n**história.** h\n` })
  try {
    const help = await repo.call('req_ajuda', { gravar: true })
    assert.equal(help.arquivo, 'AGENTS.md')
    const text = await repo.read('AGENTS.md')
    assert.ok(text.split('\n').length <= 20)
    assert.match(text, /gerado por req_ajuda/)
    assert.match(text, /\/revisar/)
    assert.match(text, /\/revisar-prioridades/)
    assert.doesNotMatch(text, /features\/a\//)
    const helpAll = await repo.call('req_ajuda')
    assert.ok(helpAll.comandos.some(item => item.comando === '/status'))
    assert.match(helpAll.texto, /## Comandos/)
    await repo.write('features/a/README.md', '# índice\n')
    const v = await repo.call('req_validate')
    assert.ok(v.erros.some(item => /README de índice é proibido/.test(item)))
  } finally {
    await repo.cleanup()
  }
})

test('req_todo limpa duplicata e arquivo:linha que desapareceu, sem exigir TODO', async () => {
  const repo = await fixture({ 'features/a/f.md': `# a\n\n> a\n${META}\n` })
  try {
    const empty = await repo.call('req_todo', { acao: 'limpar' })
    assert.equal(empty.existe, false)
    await repo.write('TODO.md', '# TODO\n\n## revisar\n\n- a — impacto: baixo.\n- a — impacto: baixo.\n- b em features/a/nao-existe.md:9 — impacto: alto.\n')
    const out = await repo.call('req_todo', { acao: 'limpar' })
    assert.equal(out.totalRemovidos, 2)
    const text = await repo.read('TODO.md')
    assert.equal((text.match(/^- a /gm) ?? []).length, 1)
    assert.doesNotMatch(text, /nao-existe/)
  } finally {
    await repo.cleanup()
  }
})

test('portão grava baseline e falha quando a cobertura piora', async () => {
  const repo = await fixture({
    'features/a/f.md': `# a\n\n> a\n\n## \`x\`\n> x\n${META}\n\n**história.** h\n`,
    'domain/personas/p.md': '# p\n\n> p\n\n## `maria`\n> maria\n\n**quem é.** condutora\n',
    'domain/scenarios/s.md': '# s\n\n> s\n\n## `c`\n> c\n\n**quem.** `x`\n**onde.** a\n**o que acontece.** b\n**o que se espera.** c\n**features.** `x`\n**deriva de.** —\n',
  })
  try {
    const first = await repo.call('req_validate', { portao: true })
    assert.equal(first.portao.passou, true)
    assert.equal(first.portao.criado, true)
    await repo.write('domain/scenarios/s.md', '# s\n\n> s\n')
    await assert.rejects(repo.call('req_validate', { portao: true }), /portão de cobertura falhou/)
  } finally {
    await repo.cleanup()
  }
})

test('req_aplicar corrige um arquivo por vez e devolve diff', async () => {
  const repo = await fixture({ 'product/p.md': '# p\n\n> p\n\nlinha antiga\n' })
  try {
    const dry = await repo.call('req_aplicar', { arquivo: 'product/p.md', antigo: 'linha antiga', novo: 'linha nova', dry_run: true })
    assert.equal(dry.dry_run, true)
    assert.match(await repo.read('product/p.md'), /linha antiga/)
    const done = await repo.call('req_aplicar', { arquivo: 'product/p.md', antigo: 'linha antiga', novo: 'linha nova' })
    assert.equal(done.acao, 'aplicado')
    assert.match(await repo.read('product/p.md'), /linha nova/)
  } finally {
    await repo.cleanup()
  }
})

test('cursor do lote é arquivo:linha e continua após edição', async () => {
  const blocks = []
  for (let i = 0; i < 8; i++) blocks.push(`## \`c-${i}\`\n> d\n${META}\n\n**história.** h\n\n${'texto '.repeat(80)}\n`)
  const repo = await fixture({ 'features/a/f.md': `# f\n\n> f\n\n${blocks.join('\n')}` })
  try {
    const first = await repo.tools.get('req_review').execute({ raiz: repo.base, acao: 'lote', limite: 2000 }, {})
    const cursor = first.match(/cursor "([^"]+)"/)?.[1]
    assert.match(cursor, /^features\/a\/f\.md:\d+$/)
    await repo.write('features/a/f.md', (await repo.read('features/a/f.md')).replace('## `c-0`', '## `c-0`\n\nparágrafo novo'))
    const second = await repo.tools.get('req_review').execute({ raiz: repo.base, acao: 'lote', cursor, limite: 2000 }, {})
    assert.doesNotMatch(second, /^REVISÃO — fim/)
  } finally {
    await repo.cleanup()
  }
})
