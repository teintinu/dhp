import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './helpers.js'

test('req_feature_update cria seção em card completo na ordem canônica e é idempotente', async () => {
  const repo = await fixture({
    'features/carros/rota.md': [
      '# `rota`',
      '',
      '> quero chegar',
      '',
      '## entra',
      '',
      '- origem',
      '',
      '## sai',
      '',
      '- caminho',
      '',
      '## variações',
      '',
      '| variação | efeito |',
      '|---|---|',
      '| chuva | devagar |',
      '',
      '## bordas',
      '',
      '- sem dado',
      '',
    ].join('\n'),
  })
  try {
    const first = await repo.call('req_feature_update', { id: 'rota', campo: 'historia', valor: 'quero chegar sem me perder' })
    assert.equal(first.acao, 'criada')
    let text = await repo.read('features/carros/rota.md')
    assert.match(text, /## história\n\nquero chegar sem me perder/)
    assert.ok(text.indexOf('## história') < text.indexOf('## entra'))
    assert.ok(text.indexOf('## entra') < text.indexOf('## sai'))

    const second = await repo.call('req_feature_update', { id: 'rota', campo: 'historia', valor: 'quero chegar sem me perder' })
    assert.equal(second.acao, 'atualizada')
    text = await repo.read('features/carros/rota.md')
    assert.equal((text.match(/## história/g) ?? []).length, 1)
    assert.equal(second.diff.totalMudancas, 0)
  } finally {
    await repo.cleanup()
  }
})

test('req_feature_update cria seção em card vazio', async () => {
  const repo = await fixture({
    'features/carros/vazia.md': '# `vazia`\n\n> resumo\n',
  })
  try {
    const historia = await repo.call('req_feature_update', { id: 'vazia', campo: 'historia', valor: 'alguém quer algo' })
    assert.equal(historia.acao, 'criada')
    const entra = await repo.call('req_feature_update', { id: 'vazia', campo: 'entra', valor: 'um dado' })
    assert.equal(entra.acao, 'criada')
    const text = await repo.read('features/carros/vazia.md')
    assert.match(text, /## história\n\nalguém quer algo/)
    assert.match(text, /## entra\n\num dado/)
    assert.ok(text.indexOf('## história') < text.indexOf('## entra'))
  } finally {
    await repo.cleanup()
  }
})

test('req_feature_update insere antes do mapa em arquivo multipropósito', async () => {
  const repo = await fixture({
    'features/carros/carros.md': [
      '# carros',
      '',
      '## `a`',
      '',
      '**história.** a.',
      '**sai.** resultado a.',
      '',
      '## `b`',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `a` | — | — | — |',
      '| `b` | — | — | — |',
      '',
      '## fora de escopo',
      '',
      '- nada',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_feature_update', { id: 'b', campo: 'historia', valor: 'b quer algo' })
    assert.equal(result.acao, 'criada')
    const text = await repo.read('features/carros/carros.md')
    assert.ok(text.indexOf('**história.** b quer algo') < text.indexOf('## Mapa da família'))
    assert.match(text, /## Mapa da família\n\n\| feature \| quem \| flags \| depende \|/)
  } finally {
    await repo.cleanup()
  }
})

test('req_map_row rejeita dependência que cria ciclo e aponta o ciclo', async () => {
  const repo = await fixture({
    'features/carros/carros.md': [
      '# carros',
      '',
      '## `a`',
      '',
      '**história.** a.',
      '**sai.** a.',
      '',
      '## `b`',
      '',
      '**história.** b.',
      '**sai.** b.',
      '',
      '## `c`',
      '',
      '**história.** c.',
      '**sai.** c.',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `a` | — | — | `b` |',
      '| `b` | — | — | `c` |',
      '| `c` | — | — | — |',
      '',
    ].join('\n'),
  })
  try {
    await assert.rejects(
      repo.call('req_map_row', { operacao: 'set', id: 'c', arquivo: 'features/carros/carros.md', campo: 'depende', valor: 'a' }),
      /ciclo: a → b → c → a/,
    )
    const text = await repo.read('features/carros/carros.md')
    assert.match(text, /\| `c` \| — \| — \| — \|/)
  } finally {
    await repo.cleanup()
  }
})

test('req_map_row rejeita curinga', async () => {
  const repo = await fixture({
    'features/carros/carros.md': [
      '# carros',
      '',
      '## `a`',
      '',
      '**história.** a.',
      '**sai.** a.',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `a` | — | — | — |',
      '',
    ].join('\n'),
  })
  try {
    await assert.rejects(
      repo.call('req_map_row', { operacao: 'set', id: 'a', arquivo: 'features/carros/carros.md', campo: 'depende', valor: 'registrar-*' }),
      /curinga/,
    )
  } finally {
    await repo.cleanup()
  }
})

test('req_feature_move falha com colisão de id no destino', async () => {
  const repo = await fixture({
    'features/carros/familia.md': '# carros\n\n## `a`\n\n**história.** a.\n**sai.** a.\n',
    'features/carros/a.md': '# `a`\n\n## história\n\na.\n',
  })
  try {
    await assert.rejects(
      repo.call('req_feature_move', { id: 'a', origem: 'features/carros/familia.md', destino: 'features/carros/a.md' }),
      /já existe no destino/,
    )
    const text = await repo.read('features/carros/familia.md')
    assert.match(text, /## `a`/)
  } finally {
    await repo.cleanup()
  }
})

test('req_case_link em lote devolve ligado, erro e ligado sem abortar', async () => {
  const repo = await fixture({
    'features/carros/carros.md': '# carros\n\n## `feat-1`\n\n**história.** x.\n**sai.** y.\n',
    'domain/cenarios/geral.md': [
      '# cenários',
      '',
      '## `cer-1`',
      '',
      '**quem.** `maria`',
      '**onde.** casa',
      '**o que acontece.** algo',
      '**o que se espera.** nada',
      '',
    ].join('\n'),
    'domain/test-cases/geral.md': [
      '# test-cases',
      '',
      '## `caso-1`',
      '',
      'dado que a',
      'quando b',
      'então c',
      '',
      '## `caso-3`',
      '',
      'dado que x',
      'quando y',
      'então z',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_case_link', {
      casos: ['caso-1', 'nao-existe', 'caso-3'],
      cenario: 'cer-1',
      feature: 'feat-1',
    })
    assert.equal(result.total, 3)
    assert.deepEqual(result.itens.map(item => item.resultado), ['ligado', 'erro', 'ligado'])
    assert.match(result.itens[1].motivo, /não encontrado/)
    const text = await repo.read('domain/test-cases/geral.md')
    assert.equal((text.match(/cenário: `cer-1`/g) ?? []).length, 2)
    assert.equal((text.match(/feature: `feat-1`/g) ?? []).length, 2)
  } finally {
    await repo.cleanup()
  }
})

test('req_doc_edit exige trecho único e devolve linha das ocorrências', async () => {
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
      'linha única',
      '',
    ].join('\n'),
  })
  try {
    await assert.rejects(
      repo.call('req_doc_edit', { arquivo: 'product/visao.md', ancora: 'problema', operacao: 'replace', antigo: 'texto repetido', novo: 'novo' }),
      /2 ocorrências.*product\/visao\.md:\d+/,
    )
    const result = await repo.call('req_doc_edit', { arquivo: 'product/visao.md', ancora: 'problema', operacao: 'replace', antigo: 'linha única', novo: 'linha corrigida' })
    assert.equal(result.acao, 'substituido')
    const text = await repo.read('product/visao.md')
    assert.equal((text.match(/linha corrigida/g) ?? []).length, 1)
  } finally {
    await repo.cleanup()
  }
})

test('req_map_row faz set, add e remove preservando o resto do mapa', async () => {
  const repo = await fixture({
    'features/carros/carros.md': [
      '# carros',
      '',
      '## `a`',
      '',
      '**história.** a.',
      '**sai.** a.',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `a` | — | — | — |',
      '',
      '## fora de escopo',
      '',
      '- nada',
      '',
    ].join('\n'),
  })
  try {
    const set = await repo.call('req_map_row', { operacao: 'set', id: 'a', arquivo: 'features/carros/carros.md', campo: 'flags', valor: 'offline, mapas' })
    assert.equal(set.acao, 'atualizada')
    let text = await repo.read('features/carros/carros.md')
    assert.match(text, /\| `a` \| — \| `offline`, `mapas` \| — \|/)

    const add = await repo.call('req_map_row', { operacao: 'add', id: 'b', arquivo: 'features/carros/carros.md', quem: 'maria', depende: 'a' })
    assert.equal(add.acao, 'adicionada')
    text = await repo.read('features/carros/carros.md')
    assert.match(text, /\| `b` \| maria \| — \| `a` \|/)

    const remove = await repo.call('req_map_row', { operacao: 'remove', id: 'b', arquivo: 'features/carros/carros.md' })
    assert.equal(remove.acao, 'removida')
    text = await repo.read('features/carros/carros.md')
    assert.doesNotMatch(text, /\| `b` \|/)
    assert.match(text, /## fora de escopo/)
  } finally {
    await repo.cleanup()
  }
})

test('req_feature_move leva card, mapa e converte para arquivo próprio', async () => {
  const repo = await fixture({
    'features/carros/carros.md': [
      '# carros',
      '',
      '## `a`',
      '',
      '**história.** a.',
      '**sai.** a.',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `a` | maria | `offline` | — |',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_feature_move', { id: 'a', origem: 'features/carros/carros.md', destino: 'features/carros/a.md' })
    assert.equal(result.acao, 'movida')
    const source = await repo.read('features/carros/carros.md')
    assert.doesNotMatch(source, /## `a`/)
    assert.doesNotMatch(source, /\| `a` \|/)
    const dest = await repo.read('features/carros/a.md')
    assert.match(dest, /## `a`/)
    assert.match(dest, /\*\*história\.\*\* a\./)
    assert.match(dest, /## Mapa da família/)
    assert.match(dest, /\| `a` \| maria \| `offline` \| — \|/)
  } finally {
    await repo.cleanup()
  }
})

test('req_doc_edit faz append e delete de seção', async () => {
  const repo = await fixture({
    'product/visao.md': [
      '# visão',
      '',
      '## problema',
      '',
      'texto',
      '',
      '## fora',
      '',
      '- item',
      '',
    ].join('\n'),
  })
  try {
    const append = await repo.call('req_doc_edit', { arquivo: 'product/visao.md', ancora: 'problema', operacao: 'append', novo: 'nova linha' })
    assert.equal(append.acao, 'acrescentado')
    let text = await repo.read('product/visao.md')
    assert.match(text, /texto\n\nnova linha\n\n## fora/)

    const remove = await repo.call('req_doc_edit', { arquivo: 'product/visao.md', ancora: 'fora', operacao: 'delete' })
    assert.equal(remove.acao, 'removido')
    text = await repo.read('product/visao.md')
    assert.doesNotMatch(text, /## fora/)
    assert.match(text, /nova linha/)
  } finally {
    await repo.cleanup()
  }
})

test('req_delete recusa referência e faz backup quando liberado', async () => {
  const repo = await fixture({
    'product/doc.md': '# doc\n\nconteúdo\n',
    'product/livre.md': '# livre\n\nconteúdo\n',
    'domain/cenarios/geral.md': [
      '# cenários',
      '',
      '## `cer-1`',
      '',
      '**quem.** `maria`',
      '**onde.** casa',
      '**o que acontece.** algo',
      '**o que se espera.** nada',
      '',
      'ver [doc](../../product/doc.md)',
      '',
    ].join('\n'),
  })
  try {
    await assert.rejects(
      repo.call('req_delete', { arquivo: 'product/doc.md', confirmar: true }),
      /recusado.*cenário|recusado.*domain\/cenarios/,
    )
    assert.equal(await repo.exists('product/doc.md'), true)

    const result = await repo.call('req_delete', { arquivo: 'product/livre.md', confirmar: true })
    assert.equal(result.acao, 'removido')
    assert.equal(await repo.exists('product/livre.md'), false)
    assert.match(result.backup, /\.req-backup\//)
    assert.equal(await repo.exists(result.backup), true)
  } finally {
    await repo.cleanup()
  }
})

test('dry_run devolve diff e não grava', async () => {
  const repo = await fixture({
    'features/carros/rota.md': '# `rota`\n\n## entra\n\n- x\n',
  })
  try {
    const before = await repo.read('features/carros/rota.md')
    const result = await repo.call('req_feature_update', { id: 'rota', campo: 'historia', valor: 'nova', dry_run: true })
    assert.equal(result.acao, 'criada')
    assert.equal(result.dry_run, true)
    assert.ok(result.diff.totalMudancas > 0)
    assert.equal(await repo.read('features/carros/rota.md'), before)
  } finally {
    await repo.cleanup()
  }
})

test('req_feature_update aceita **campo.** e ## campo na mesma atualização', async () => {
  const repo = await fixture({
    'features/carros/rota.md': [
      '# `rota`',
      '',
      '**entra.** antigo',
      '',
      '## sai',
      '',
      'saída antiga',
      '',
    ].join('\n'),
  })
  try {
    const a = await repo.call('req_feature_update', { id: 'rota', campo: 'entra', valor: 'novo dado' })
    const b = await repo.call('req_feature_update', { id: 'rota', campo: 'sai', valor: 'nova saída' })
    assert.equal(a.acao, 'atualizada')
    assert.equal(b.acao, 'atualizada')
    const text = await repo.read('features/carros/rota.md')
    assert.match(text, /\*\*entra\.\*\* novo dado/)
    assert.match(text, /## sai\n\nnova saída/)
    assert.doesNotMatch(text, /saída antiga/)
  } finally {
    await repo.cleanup()
  }
})

test('req_archive marca aposentada e remove a linha do mapa', async () => {
  const repo = await fixture({
    'features/carros/carros.md': [
      '# carros',
      '',
      '## `a`',
      '',
      '**história.** a.',
      '**sai.** a.',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `a` | — | — | — |',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_archive', { id: 'a', motivo: 'substituída por b' })
    assert.equal(result.acao, 'aposentada')
    const text = await repo.read('features/carros/carros.md')
    assert.match(text, /\*\*aposentada\.\*\* substituída por b/)
    assert.doesNotMatch(text, /\| `a` \|/)
  } finally {
    await repo.cleanup()
  }
})

test('req_merge funde conteúdo, referências e linha do mapa', async () => {
  const repo = await fixture({
    'features/carros/carros.md': [
      '# carros',
      '',
      '## `planejar-viagem`',
      '',
      '**história.** planejar.',
      '**sai.** plano.',
      '',
      '## `criar-viagem`',
      '',
      '**história.** criar.',
      '**bordas.** sem destino.',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `planejar-viagem` | maria | — | — |',
      '| `criar-viagem` | joao | `offline` | — |',
      '',
    ].join('\n'),
    'domain/cenarios/geral.md': [
      '# cenários',
      '',
      '## `cer-1`',
      '',
      '**quem.** `maria`',
      '**onde.** casa',
      '**o que acontece.** algo',
      '**o que se espera.** nada',
      '**features.** `criar-viagem`',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_merge', { origem: 'criar-viagem', destino: 'planejar-viagem' })
    assert.equal(result.acao, 'mesclado')
    const carros = await repo.read('features/carros/carros.md')
    assert.doesNotMatch(carros, /## `criar-viagem`/)
    assert.match(carros, /\*\*bordas\.\*\* sem destino/)
    assert.equal((carros.match(/\| `planejar-viagem` \|/g) ?? []).length, 1)
    assert.match(carros, /`offline`/)
    const cenarios = await repo.read('domain/cenarios/geral.md')
    assert.match(cenarios, /\*\*features\.\*\* `planejar-viagem`/)
  } finally {
    await repo.cleanup()
  }
})
