import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './helpers.js'

const familyWithTail = (last = 'b') => [
  '# carros',
  '',
  '## `a`',
  '',
  '**história.** a.',
  '**sai.** a.',
  '',
  `## \`${last}\``,
  '',
  '**história.** b.',
  '**bordas.** sem dado.',
  '',
  '## Mapa da família',
  '',
  '| feature | quem | flags | depende |',
  '|---|---|---|---|',
  '| `a` | maria | — | — |',
  `| \`${last}\` | joao | — | — |`,
  '',
  '## fora de escopo',
  '',
  '- a família não faz isso',
  '',
  '## Perguntas abertas',
  '',
  '- `q1` — decidir algo. impacto: médio.',
  '',
].join('\n')

test('req_feature_move do último card preserva a cauda da família', async () => {
  const repo = await fixture({ 'features/carros/carros.md': familyWithTail('b') })
  try {
    const result = await repo.call('req_feature_move', { id: 'b', origem: 'features/carros/carros.md', destino: 'features/carros/b.md' })
    assert.equal(result.acao, 'movida')
    const source = await repo.read('features/carros/carros.md')
    assert.match(source, /## fora de escopo/)
    assert.match(source, /- a família não faz isso/)
    assert.match(source, /## Perguntas abertas/)
    assert.match(source, /`q1`/)
    assert.doesNotMatch(source, /## `b`/)
    const dest = await repo.read('features/carros/b.md')
    assert.match(dest, /## `b`/)
    assert.match(dest, /\*\*bordas\.\*\* sem dado\./)
    assert.doesNotMatch(dest, /fora de escopo/)
    assert.doesNotMatch(dest, /Perguntas abertas/)
    assert.equal(result.validacao.totalErros, 0)
  } finally {
    await repo.cleanup()
  }
})

test('req_merge do último card preserva mapa de outra feature, cauda e troca referências dentro do card', async () => {
  const repo = await fixture({
    'features/carros/carros.md': [
      '# carros',
      '',
      '## `planejar-viagem`',
      '',
      '**história.** usa `criar-viagem`.',
      '**sai.** plano.',
      '',
      '## `criar-viagem`',
      '',
      '**história.** criar.',
      '**bordas.** sem destino.',
      '',
      '## `terceira`',
      '',
      '**história.** terceira.',
      '**sai.** terceira.',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `planejar-viagem` | maria | — | `criar-viagem` |',
      '| `criar-viagem` | joao | `offline` | — |',
      '| `terceira` | ana | — | — |',
      '',
      '## fora de escopo',
      '',
      '- a família não faz isso',
      '',
      '## Perguntas abertas',
      '',
      '- `q1` — decidir algo. impacto: médio.',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_merge', { origem: 'criar-viagem', destino: 'planejar-viagem' })
    assert.equal(result.acao, 'mesclado')
    const text = await repo.read('features/carros/carros.md')
    assert.doesNotMatch(text, /## `criar-viagem`/)
    assert.match(text, /## fora de escopo/)
    assert.match(text, /- a família não faz isso/)
    assert.match(text, /## Perguntas abertas/)
    assert.match(text, /`q1`/)
    assert.match(text, /`terceira` \| ana/)
    assert.match(text, /usa `planejar-viagem`/)
    assert.doesNotMatch(text, /`planejar-viagem` \| maria \| — \| `criar-viagem`/)
    assert.match(text, /`planejar-viagem` \| maria \| `offline` \| — \|/)
    assert.equal(result.validacao.totalErros, 0)
  } finally {
    await repo.cleanup()
  }
})

test('req_archive mantém a validação sem erros', async () => {
  const repo = await fixture({ 'features/carros/carros.md': familyWithTail('b') })
  try {
    const result = await repo.call('req_archive', { id: 'b', motivo: 'absorvida' })
    assert.equal(result.acao, 'aposentada')
    assert.equal(result.validacao.totalErros, 0)
    const text = await repo.read('features/carros/carros.md')
    assert.match(text, /\*\*aposentada\.\*\* absorvida/)
    assert.doesNotMatch(text, /\| `b` \|/)
  } finally {
    await repo.cleanup()
  }
})

test('req_feature_update encontra seção depois do mapa em card completo e não duplica', async () => {
  const repo = await fixture({
    'features/integracoes/prov.md': [
      '# `integracao-prov`',
      '',
      '## história',
      '',
      'usa algo',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `integracao-prov` | — | — | — |',
      '',
      '## fora de escopo',
      '',
      '- nada',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_feature_update', { id: 'integracao-prov', campo: 'fora de escopo', valor: '- não faz chamadas' })
    assert.equal(result.acao, 'atualizada')
    const text = await repo.read('features/integracoes/prov.md')
    assert.equal((text.match(/## fora de escopo/g) ?? []).length, 1)
    assert.match(text, /## fora de escopo\n\n- não faz chamadas/)
    assert.doesNotMatch(text, /- nada/)
  } finally {
    await repo.cleanup()
  }
})

test('req_feature_move preserva tabela em ## variações ao ir para a família', async () => {
  const repo = await fixture({
    'features/carros/carros.md': '# carros\n\n## Mapa da família\n\n| feature | quem | flags | depende |\n|---|---|---|---|\n| `a` | — | — | — |\n',
    'features/carros/a.md': [
      '# `a`',
      '',
      '## história',
      '',
      'h',
      '',
      '## variações',
      '',
      '| variação | efeito |',
      '|---|---|',
      '| chuva | devagar |',
      '',
      '## sai',
      '',
      's',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_feature_move', { id: 'a', origem: 'features/carros/a.md', destino: 'features/carros/carros.md' })
    assert.equal(result.acao, 'movida')
    const text = await repo.read('features/carros/carros.md')
    assert.match(text, /## variações\n\n\| variação \| efeito \|\n\|---\|---\|\n\| chuva \| devagar \|/)
    assert.doesNotMatch(text, /\*\*variações\.\*\* \|/)
  } finally {
    await repo.cleanup()
  }
})

test('req_doc_edit informa as linhas exatas das ocorrências', async () => {
  const repo = await fixture({
    'product/visao.md': [
      '# visão',
      '',
      '## problema',
      '',
      'texto repetido',
      '',
      'texto repetido',
      '',
    ].join('\n'),
  })
  try {
    await assert.rejects(
      repo.call('req_doc_edit', { arquivo: 'product/visao.md', ancora: 'problema', operacao: 'replace', antigo: 'texto repetido', novo: 'novo' }),
      (error) => {
        assert.match(error.message, /product\/visao\.md:5/)
        assert.match(error.message, /product\/visao\.md:7/)
        return true
      },
    )
  } finally {
    await repo.cleanup()
  }
})

test('req_delete recusa apagar arquivo que contém card', async () => {
  const repo = await fixture({
    'features/carros/a.md': '# `a`\n\n## história\n\nh\n',
  })
  try {
    await assert.rejects(
      repo.call('req_delete', { arquivo: 'features/carros/a.md', confirmar: true }),
      /remove documentos, não cards.*req_archive/s,
    )
    assert.equal(await repo.exists('features/carros/a.md'), true)
  } finally {
    await repo.cleanup()
  }
})

test('req_merge de cenário não duplica campos e une features', async () => {
  const repo = await fixture({
    'domain/cenarios/geral.md': [
      '# cenários',
      '',
      '## `cer-a`',
      '',
      '**quem.** `maria`',
      '**onde.** casa',
      '**o que acontece.** algo',
      '**o que se espera.** nada',
      '**features.** `f1`',
      '',
      '## `cer-b`',
      '',
      '**quem.** `maria`',
      '**onde.** rua',
      '**o que acontece.** outra coisa',
      '**o que se espera.** outra',
      '**features.** `f2`',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_merge', { origem: 'cer-b', destino: 'cer-a' })
    assert.equal(result.acao, 'mesclado')
    const text = await repo.read('domain/cenarios/geral.md')
    assert.equal((text.match(/\*\*onde\.\*\*/g) ?? []).length, 1)
    assert.equal((text.match(/\*\*o que acontece\.\*\*/g) ?? []).length, 1)
    assert.match(text, /\*\*features\.\*\* `f1`, `f2`/)
    assert.doesNotMatch(text, /## `cer-b`/)
  } finally {
    await repo.cleanup()
  }
})

test('req_merge dry_run não grava', async () => {
  const repo = await fixture({
    'features/carros/carros.md': '# carros\n\n## `a`\n\n**história.** a.\n**sai.** a.\n\n## `b`\n\n**história.** b.\n**sai.** b.\n\n## Mapa da família\n\n| feature | quem | flags | depende |\n|---|---|---|---|\n| `a` | — | — | — |\n| `b` | — | — | — |\n',
  })
  try {
    const before = await repo.read('features/carros/carros.md')
    const result = await repo.call('req_merge', { origem: 'b', destino: 'a', dry_run: true })
    assert.equal(result.dry_run, true)
    assert.equal(await repo.read('features/carros/carros.md'), before)
  } finally {
    await repo.cleanup()
  }
})
