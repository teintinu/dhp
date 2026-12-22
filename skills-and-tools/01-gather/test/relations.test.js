import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './helpers.js'

const META = '> Importância: 1 Prioridade: 1'

test('cobertura, mapa e grafo saem de citações, sem campo-lista', async () => {
  const repo = await fixture({
    'features/a/f.md': [
      '# a',
      '',
      '## `x`',
      '> x',
      META,
      '',
      '**história.** h',
      '**quem usa.** `maria`',
      '**entra.** e',
      '**sai.** s',
      '**bordas.** quando `y` falha',
      '',
      '## `y`',
      '> y',
      META,
      '',
      '**história.** h',
      '**quem usa.** `maria`',
      '**entra.** e',
      '**sai.** s',
      '',
      '## fora de escopo',
      '',
      '- nada',
      '',
    ].join('\n'),
    'features/integrations/i.md': [
      '# `integracao-provedor`',
      '',
      '> provedor',
      '',
      '## descrição',
      '',
      'atende `x`, não atende `y`',
      '',
      '## url',
      '',
      '- https://example.com',
      '',
      '## pricing',
      '',
      'p',
      '',
      '## licenciamento',
      '',
      'l',
      '',
      '**camada.** ambos',
      '',
    ].join('\n'),
    'domain/personas/p.md': '# p\n\n> p\n\n## `maria`\n> maria\n\n**quem é.** condutora\n',
    'domain/scenarios/s.md': [
      '# s',
      '',
      '> s',
      '',
      '## `c`',
      '> c',
      '',
      '**quem.** `maria`',
      '**onde.** rua',
      '**o que acontece.** usa `x` e `y`',
      '**o que se espera.** nada',
      '**deriva de.** —',
      '',
    ].join('\n'),
  })
  try {
    const map = await repo.call('req_mapa', { familia: 'a' })
    assert.deepEqual(map.colunas, ['feature', 'quem', 'flags', 'cita'])
    assert.match(map.mapa, /`x` \| `maria` \| — \| `y`/)
    assert.deepEqual(map.provedores.x, ['integracao-provedor'])
    assert.deepEqual(map.provedores.y, [])

    const graph = await repo.call('req_graph', { id: 'x' })
    assert.deepEqual(graph.cita, ['y'])
    assert.deepEqual(graph.oferecidaPor, ['integracao-provedor'])
    assert.equal(graph.depende, undefined)

    const status = await repo.call('req_status')
    assert.equal(status.cobertura.featuresComCenario, 2)
    assert.equal(status.cobertura.percentualCenario, 100)
    const v = await repo.call('req_validate')
    assert.equal(v.erros.length, 0)
  } finally {
    await repo.cleanup()
  }
})

test('regra sem escopo e sem origem é válida', async () => {
  const repo = await fixture({
    'rules/r.md': [
      '# r',
      '',
      '> r',
      '',
      '## `sem-ad`',
      '> sem anúncio',
      '',
      '**enunciado.** sem SDK de advertising',
      '**como verificar.** revisar',
      '',
    ].join('\n'),
  })
  try {
    const v = await repo.call('req_validate')
    assert.equal(v.erros.length, 0)
    assert.equal(v.avisos.some(item => /sem escopo|sem origem/.test(item)), false)
  } finally {
    await repo.cleanup()
  }
})

test('auditoria aponta campos-lista e origem como legado', async () => {
  const repo = await fixture({
    'feature.md': '# nada\n',
    'features/a/f.md': [
      '# a',
      '',
      '## `x`',
      '> x',
      META,
      '',
      '**história.** h',
      '**entra.** e',
      '**sai.** s',
      '**depende de.** `y`',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | fontes | flags | depende |',
      '|---|---|---|---|---|',
      '| `x` | — | osm | — | `y` |',
      '',
    ].join('\n'),
    'features/integrations/i.md': '# `integracao-i`\n\n> i\n\n## features relacionadas\n\n- `x`\n',
    'domain/scenarios/s.md': '# s\n\n> s\n\n## `c`\n> c\n\n**quem.** `x`\n**onde.** a\n**o que acontece.** b\n**o que se espera.** c\n**features.** `x`\n**deriva de.** —\n',
    'domain/personas/p.md': '# p\n\n> p\n\n## `maria`\n> maria\n\n**quem é.** condutora\n\n## features que toca\n\n- `x`\n',
    'rules/r.md': '# r\n\n> r\n\n## `regra`\n> r\n\n**enunciado.** e\n**escopo.** `x`\n**origem.** o antigo documento\n**como verificar.** v\n',
  })
  try {
    const report = await repo.call('req_audit', { detalhe: 'completo' })
    const texto = report.achados.map(item => `${item.regra}: ${item.motivo}`).join('\n')
    assert.match(texto, /campo-lista: campo depende de na feature/)
    assert.match(texto, /campo-lista: lista de features relacionadas/)
    assert.match(texto, /campo-lista: campo features no cenário/)
    assert.match(texto, /campo-lista: features que toca na persona/)
    assert.match(texto, /campo-lista: campo escopo na regra/)
    assert.match(texto, /historico: campo origem na regra/)
    assert.match(texto, /campo-lista: coluna ou campo fontes/)
    assert.ok(report.achados.every(item => item.destino))
  } finally {
    await repo.cleanup()
  }
})

test('req_feature_create cria card em arquivo numerado na família', async () => {
  const repo = await fixture({
    'features/a/f.md': `# a\n\n> a\n\n## \`x\`\n> x\n${META}\n\n**história.** h\n**entra.** e\n**sai.** s\n\n## fora de escopo\n\n- nada\n`,
  })
  try {
    const result = await repo.call('req_feature_create', { familia: 'a', id: 'z', historia: 'h', sai: 's' })
    assert.equal(result.criado, 'z')
    assert.equal(result.arquivo, 'features/a/02-z.md')
    const created = await repo.read('features/a/02-z.md')
    assert.match(created, /# `z`/)
    assert.match(created, /\*\*história\.\*\* h/)
    const family = await repo.read('features/a/f.md')
    assert.match(family, /## fora de escopo/)
    assert.equal(family.includes('## `z`'), false)
  } finally {
    await repo.cleanup()
  }
})
