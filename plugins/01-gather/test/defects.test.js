import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './helpers.js'

const multiCardSource = [
  '# planejar',
  '',
  '## `comparar-rotas`',
  '',
  '### historia',
  '',
  'quero comparar',
  '',
  '### entra',
  '',
  '- origem',
  '',
  '**sai.** rota',
  '',
  '### bordas',
  '',
  '- sem rota',
  '',
  '## `outra`',
  '',
  '**história.** outra.',
  '**sai.** outra.',
  '',
  '## Mapa da família',
  '',
  '| feature | quem | flags | depende | fontes |',
  '|---|---|---|---|---|',
  '| `comparar-rotas` | maria | `x` | — | api |',
  '| `outra` | joao | — | — | — |',
  '',
].join('\n')

test('move de arquivo multi-card para arquivo novo: corpo uma vez, nível do destino e mapa completo', async () => {
  const repo = await fixture({ 'features/planejar/comparar-e-escolher.md': multiCardSource })
  try {
    const result = await repo.call('req_feature_move', {
      id: 'comparar-rotas',
      origem: 'features/planejar/comparar-e-escolher.md',
      destino: 'features/planejar/comparar-rotas.md',
    })
    assert.equal(result.acao, 'movida')
    const dest = await repo.read('features/planejar/comparar-rotas.md')
    assert.equal((dest.match(/### entra/g) ?? []).length, 1)
    assert.equal((dest.match(/\*\*sai\.\*\*/g) ?? []).length, 1)
    assert.equal((dest.match(/### bordas/g) ?? []).length, 1)
    assert.match(dest, /^## `comparar-rotas`/m)
    assert.doesNotMatch(dest, /^# `comparar-rotas`/m)
    assert.doesNotMatch(dest, /## Mapa da família/)
    const family = await repo.read('features/planejar/comparar-e-escolher.md')
    assert.match(family, /\| feature \| quem \| flags \| depende \| fontes \|/)
    assert.match(family, /\| `comparar-rotas` \| maria \| `x` \| — \| api \|/)
  } finally {
    await repo.cleanup()
  }
})

test('conversão de nível no move não duplica campos de estilos misturados', async () => {
  const repo = await fixture({
    'features/planejar/origem.md': [
      '# planejar',
      '',
      '## `comparar-rotas`',
      '',
      '### entra',
      '',
      '- origem',
      '',
      '**sai.** rota',
      '',
      '### bordas',
      '',
      '- sem rota',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `comparar-rotas` | maria | — | — |',
      '',
    ].join('\n'),
    'features/planejar/destino.md': [
      '# `outra`',
      '',
      '## história',
      '',
      'outra',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `outra` | ana | — | — |',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_feature_move', {
      id: 'comparar-rotas',
      origem: 'features/planejar/origem.md',
      destino: 'features/planejar/destino.md',
    })
    assert.equal(result.acao, 'movida')
    const dest = await repo.read('features/planejar/destino.md')
    assert.equal((dest.match(/### entra/g) ?? []).length, 1)
    assert.equal((dest.match(/^## sai$/gm) ?? []).length, 1)
    assert.equal((dest.match(/### bordas/g) ?? []).length, 1)
    assert.match(dest, /^# `comparar-rotas`/m)
  } finally {
    await repo.cleanup()
  }
})

test('move repetido não duplica e devolve ja_esta_no_destino', async () => {
  const repo = await fixture({ 'features/planejar/comparar-e-escolher.md': multiCardSource })
  try {
    await repo.call('req_feature_move', { id: 'comparar-rotas', origem: 'features/planejar/comparar-e-escolher.md', destino: 'features/planejar/comparar-rotas.md' })
    const before = await repo.read('features/planejar/comparar-rotas.md')
    const again = await repo.call('req_feature_move', { id: 'comparar-rotas', origem: 'features/planejar/comparar-e-escolher.md', destino: 'features/planejar/comparar-rotas.md' })
    assert.equal(again.acao, 'ja_esta_no_destino')
    assert.equal(await repo.read('features/planejar/comparar-rotas.md'), before)
    assert.equal((before.match(/### entra/g) ?? []).length, 1)
  } finally {
    await repo.cleanup()
  }
})

test('dry_run de move produz exatamente os mesmos diffs da execução real', async () => {
  const repo = await fixture({ 'features/planejar/comparar-e-escolher.md': multiCardSource })
  try {
    const args = { id: 'comparar-rotas', origem: 'features/planejar/comparar-e-escolher.md', destino: 'features/planejar/rotas-novas.md' }
    const dry = await repo.call('req_feature_move', { ...args, dry_run: true })
    const real = await repo.call('req_feature_move', args)
    assert.equal(dry.dry_run, true)
    assert.deepEqual(dry.diffs, real.diffs)
  } finally {
    await repo.cleanup()
  }
})

test('update em arquivo multi-card grava no estilo de campo e silencia o validador', async () => {
  const repo = await fixture({
    'features/planejar/familia.md': [
      '# planejar',
      '',
      '## `a`',
      '',
      '**entra.** x',
      '**sai.** y',
      '',
      '## `b`',
      '',
      '**história.** b.',
      '**sai.** b.',
      '',
    ].join('\n'),
  })
  try {
    await repo.call('req_feature_update', { id: 'a', campo: 'historia', valor: 'a quer algo' })
    const text = await repo.read('features/planejar/familia.md')
    assert.match(text, /\*\*história\.\*\* a quer algo/)
    assert.doesNotMatch(text, /^## história$/m)
    const result = await repo.call('req_validate', {})
    assert.doesNotMatch(result.avisos.join('\n'), /card `a` sem história/)
  } finally {
    await repo.cleanup()
  }
})

test('update preserva título ### sai e o validador aceita a forma', async () => {
  const repo = await fixture({
    'features/planejar/familia.md': [
      '# planejar',
      '',
      '## `a`',
      '',
      '**história.** a.',
      '**quem usa.** maria.',
      '',
      '### entra',
      '',
      'entrada',
      '',
      '### sai',
      '',
      'saída antiga',
      '',
      '## `b`',
      '',
      '**história.** b.',
      '**sai.** b.',
      '',
    ].join('\n'),
  })
  try {
    await repo.call('req_feature_update', { id: 'a', campo: 'sai', valor: 'saída nova' })
    const text = await repo.read('features/planejar/familia.md')
    assert.match(text, /### sai\n\nsaída nova/)
    assert.doesNotMatch(text, /saída antiga/)
    const result = await repo.call('req_validate', {})
    assert.doesNotMatch(result.avisos.join('\n'), /card `a` sem sai/)
  } finally {
    await repo.cleanup()
  }
})

test('quem usa é criado do zero com sinônimos e atualizado sem duplicar', async () => {
  const repo = await fixture({
    'features/planejar/familia.md': '# planejar\n\n## `a`\n\n**história.** a.\n**sai.** a.\n\n## `b`\n\n**história.** b.\n**sai.** b.\n',
  })
  try {
    const created = await repo.call('req_feature_update', { id: 'a', campo: 'quem_usa', valor: 'maria e joao' })
    assert.equal(created.acao, 'criada')
    let text = await repo.read('features/planejar/familia.md')
    assert.match(text, /\*\*quem usa\.\*\* maria e joao/)
    assert.equal((text.match(/\*\*quem usa\.\*\*/g) ?? []).length, 1)

    const updated = await repo.call('req_feature_update', { id: 'a', campo: 'quemUsa', valor: 'maria' })
    assert.equal(updated.acao, 'atualizada')
    text = await repo.read('features/planejar/familia.md')
    assert.match(text, /\*\*quem usa\.\*\* maria/)
    assert.equal((text.match(/\*\*quem usa\.\*\*/g) ?? []).length, 1)
  } finally {
    await repo.cleanup()
  }
})

test('move sem linha de origem não inventa linha e preserva o mapa do destino', async () => {
  const repo = await fixture({
    'features/planejar/origem.md': [
      '# origem',
      '',
      '## `comparar-rotas`',
      '',
      '**história.** comparar.',
      '**sai.** rota.',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '',
    ].join('\n'),
    'features/planejar/destino.md': [
      '# destino',
      '',
      '## `outra`',
      '',
      '**história.** outra.',
      '**sai.** outra.',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende | fontes |',
      '|---|---|---|---|---|',
      '| `outra` | ana | `f` | — | api |',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_feature_move', {
      id: 'comparar-rotas',
      origem: 'features/planejar/origem.md',
      destino: 'features/planejar/destino.md',
    })
    assert.match(result.avisos.join('\n'), /linha de origem não existia/)
    const dest = await repo.read('features/planejar/destino.md')
    assert.match(dest, /\| feature \| quem \| flags \| depende \| fontes \|/)
    assert.match(dest, /\| `outra` \| ana \| `f` \| — \| api \|/)
    assert.doesNotMatch(dest, /\| `comparar-rotas` \|/)
  } finally {
    await repo.cleanup()
  }
})

test('req_card_edit faz replace de trecho e append ao fim da seção', async () => {
  const repo = await fixture({
    'features/planejar/a.md': [
      '# `a`',
      '',
      '**história.** a.',
      '**quem usa.** maria.',
      '**sai.** a.',
      '',
      '### entra',
      '',
      'texto antigo',
      '',
    ].join('\n'),
  })
  try {
    const replaced = await repo.call('req_card_edit', { id: 'a', operacao: 'replace', antigo: 'texto antigo', novo: 'texto novo' })
    assert.equal(replaced.acao, 'substituido')
    const appended = await repo.call('req_card_edit', { id: 'a', operacao: 'append', secao: 'entra', novo: 'linha extra' })
    assert.equal(appended.acao, 'acrescentado')
    const text = await repo.read('features/planejar/a.md')
    assert.match(text, /texto novo/)
    assert.match(text, /linha extra/)
    assert.doesNotMatch(text, /texto antigo/)
  } finally {
    await repo.cleanup()
  }
})

test('req_card_edit recusa intervalo que atravessa a fronteira do card', async () => {
  const repo = await fixture({
    'features/planejar/familia.md': [
      '# familia',
      '',
      '## `a`',
      '',
      '**história.** a.',
      '**quem usa.** maria.',
      '**sai.** a.',
      '',
      '## `b`',
      '',
      '**história.** b.',
      '**sai.** b.',
      '',
    ].join('\n'),
  })
  try {
    const before = await repo.read('features/planejar/familia.md')
    const lines = before.split('\n')
    const bLine = lines.indexOf('## `b`') + 1
    await assert.rejects(
      repo.call('req_card_edit', { id: 'a', operacao: 'delete', linhaInicio: bLine, linhaFim: bLine }),
      /atravessa a fronteira do card/,
    )
    assert.equal(await repo.read('features/planejar/familia.md'), before)
  } finally {
    await repo.cleanup()
  }
})

test('req_card_edit remove um bloco duplicado dentro do card e mantém uma cópia', async () => {
  const repo = await fixture({
    'features/planejar/a.md': [
      '# `a`',
      '',
      '**história.** a.',
      '**quem usa.** maria.',
      '**sai.** a.',
      '',
      '### entra',
      '',
      'bloco duplicado',
      '',
      'bloco duplicado',
      '',
    ].join('\n'),
  })
  try {
    const before = await repo.read('features/planejar/a.md')
    const lines = before.split('\n')
    const first = lines.indexOf('bloco duplicado')
    const second = lines.indexOf('bloco duplicado', first + 1)
    assert.ok(second > first)
    const result = await repo.call('req_card_edit', {
      id: 'a',
      operacao: 'delete',
      linhaInicio: second + 1,
      linhaFim: second + 1,
    })
    assert.equal(result.acao, 'removido')
    const after = await repo.read('features/planejar/a.md')
    assert.equal((after.match(/bloco duplicado/g) ?? []).length, 1)
    assert.equal(result.validacao.totalErros, 0)
  } finally {
    await repo.cleanup()
  }
})

test('req_card_edit falha em trecho ambíguo, lista as ocorrências e não grava', async () => {
  const repo = await fixture({
    'features/planejar/a.md': [
      '# `a`',
      '',
      '**história.** a.',
      '**quem usa.** maria.',
      '**sai.** a.',
      '',
      '### entra',
      '',
      'bloco duplicado',
      '',
      'bloco duplicado',
      '',
    ].join('\n'),
  })
  try {
    const before = await repo.read('features/planejar/a.md')
    await assert.rejects(
      repo.call('req_card_edit', { id: 'a', operacao: 'delete', antigo: 'bloco duplicado' }),
      (error) => {
        assert.match(error.message, /2 ocorrências/)
        assert.match(error.message, /features\/planejar\/a\.md:\d+/)
        return true
      },
    )
    assert.equal(await repo.read('features/planejar/a.md'), before)
  } finally {
    await repo.cleanup()
  }
})
