import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './helpers.js'

test('campo em card multi-card usa forma bold e não cria H2 de documento', async () => {
  const repo = await fixture({
    'features/planejar/comparar-e-escolher.md': [
      '# planejar',
      '',
      '## `escolher-rota-automaticamente`',
      '',
      '**entra.** origem e destino',
      '**sai.** rota escolhida',
      '',
      '## `outra`',
      '',
      '**história.** outra.',
      '**sai.** outra.',
      '',
    ].join('\n'),
  })
  try {
    const dry = await repo.call('req_feature_update', {
      id: 'escolher-rota-automaticamente',
      campo: 'historia',
      valor: 'quero escolher a rota',
      dry_run: true,
    })
    assert.ok(dry.diff.alteracoes.some(item => item.tipo === '+' && item.texto === '**história.** quero escolher a rota'))
    assert.ok(!dry.diff.alteracoes.some(item => item.tipo === '+' && item.texto === '## história'))

    const result = await repo.call('req_feature_update', {
      id: 'escolher-rota-automaticamente',
      campo: 'historia',
      valor: 'quero escolher a rota',
    })
    assert.equal(result.acao, 'criada')
    const text = await repo.read('features/planejar/comparar-e-escolher.md')
    assert.match(text, /\*\*história\.\*\* quero escolher a rota/)
    assert.doesNotMatch(text, /^## história$/m)
    const validation = await repo.call('req_validate', {})
    assert.doesNotMatch(validation.avisos.join('\n'), /card `escolher-rota-automaticamente` sem história/)
  } finally {
    await repo.cleanup()
  }
})

test('campo em card de arquivo único preserva ## história já usado pelo card', async () => {
  const repo = await fixture({
    'features/planejar/comparar-rotas.md': [
      '# `comparar-rotas`',
      '',
      '## história',
      '',
      'história antiga',
      '',
      '## quem usa',
      '',
      'maria',
      '',
      '## entra',
      '',
      'origem',
      '',
      '## sai',
      '',
      'rota',
      '',
    ].join('\n'),
  })
  try {
    await repo.call('req_feature_update', { id: 'comparar-rotas', campo: 'historia', valor: 'história nova' })
    const text = await repo.read('features/planejar/comparar-rotas.md')
    assert.match(text, /## história\n\nhistória nova/)
    assert.doesNotMatch(text, /\*\*história\.\*\*/)
    assert.equal((text.match(/## história/g) ?? []).length, 1)
  } finally {
    await repo.cleanup()
  }
})

test('campos ### entra e ### sai no intervalo do card não geram aviso de ausência', async () => {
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
      'saída',
      '',
      '### bordas',
      '',
      'sem dado',
      '',
      '## `b`',
      '',
      '**história.** b.',
      '**sai.** b.',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_validate', {})
    assert.doesNotMatch(result.avisos.join('\n'), /card `a` sem entra/)
    assert.doesNotMatch(result.avisos.join('\n'), /card `a` sem sai/)
  } finally {
    await repo.cleanup()
  }
})

test('lote de 10 itens com um id inválido no meio aplica os outros 9', async () => {
  const cards = []
  for (let i = 1; i <= 9; i++) {
    cards.push(`## \`card-${i}\``, '', '**história.** h.', '**sai.** s.', '')
  }
  const repo = await fixture({ 'features/planejar/familia.md': ['# planejar', '', ...cards].join('\n') })
  try {
    const itens = []
    for (let i = 1; i <= 9; i++) {
      itens.push({ id: `card-${i}`, campo: 'quem usa', valor: 'maria' })
      if (i === 4) itens.push({ id: 'card-inexistente', campo: 'quem usa', valor: 'joao' })
    }
    assert.equal(itens.length, 10)
    const result = await repo.call('req_feature_update_lote', { itens })
    assert.equal(result.aplicados, 9)
    assert.equal(result.erros, 1)
    assert.equal(result.itens[4].resultado, 'erro')
    assert.match(result.itens[4].motivo, /não encontrado/)
    const text = await repo.read('features/planejar/familia.md')
    assert.equal((text.match(/\*\*quem usa\.\*\* maria/g) ?? []).length, 9)
    assert.match(result.porArquivo[0].arquivo, /familia\.md/)
    assert.equal(result.porArquivo[0].cardsAlterados, 9)
  } finally {
    await repo.cleanup()
  }
})

test('mapa aceita card da mesma família e acusa só card inexistente na família', async () => {
  const repo = await fixture({
    'features/custo/familia.md': [
      '# custo',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `apurar-custo-por-km` | maria | — | — |',
      '| `sem-card` | joao | — | — |',
      '',
    ].join('\n'),
    'features/custo/apurar-custo-por-km.md': '# `apurar-custo-por-km`\n\n## história\n\nh\n\n## quem usa\n\nmaria\n\n## entra\n\ne\n\n## sai\n\ns\n',
  })
  try {
    const result = await repo.call('req_validate', {})
    const errors = result.erros.join('\n')
    assert.doesNotMatch(errors, /linha `apurar-custo-por-km` sem card/)
    assert.match(errors, /linha `sem-card` sem card na família/)
  } finally {
    await repo.cleanup()
  }
})

test('família sem arquivo único com README de família não acusa Fora de escopo nem mapa', async () => {
  const repo = await fixture({
    'features/integracoes/README.md': [
      '# integracoes',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `integracao-a` | — | — | — |',
      '| `integracao-b` | — | — | — |',
      '',
      '## Fora de escopo',
      '',
      '- nenhuma integração foi comprada.',
      '',
    ].join('\n'),
    'features/integracoes/integracao-a.md': '# `integracao-a`\n\n## história\n\nh\n\n## descrição\n\nd\n\n## url\n\n- https://a.example\n\n## pricing\n\np\n\n## licenciamento\n\nl\n\n## features relacionadas\n\n- `feat`\n',
    'features/integracoes/integracao-b.md': '# `integracao-b`\n\n## história\n\nh\n\n## descrição\n\nd\n\n## url\n\n- https://b.example\n\n## pricing\n\np\n\n## licenciamento\n\nl\n\n## features relacionadas\n\n- `feat`\n',
    'features/carros/carros.md': '# carros\n\n## `feat`\n\n**história.** h.\n**sai.** s.\n',
  })
  try {
    const result = await repo.call('req_review', { acao: 'diagnostico' })
    assert.ok(!result.cobertura.familiasSemFora.includes('features/integracoes/'))
    assert.ok(!result.cobertura.familiasSemMapa.includes('features/integracoes/'))
  } finally {
    await repo.cleanup()
  }
})

test('req_map_row localiza mapa pelo id, mas falha listando ocorrências se repetido', async () => {
  const repo = await fixture({
    'features/a/familia.md': '# a\n\n## `unico`\n\n**história.** u.\n**sai.** u.\n\n## Mapa da família\n\n| feature | quem | flags | depende |\n|---|---|---|---|\n| `unico` | maria | — | — |\n| `repetido` | joao | — | — |\n',
    'features/a/outro.md': '# a\n\n## Mapa da família\n\n| feature | quem | flags | depende |\n|---|---|---|---|\n| `repetido` | ana | — | — |\n',
  })
  try {
    const ok = await repo.call('req_map_row', { operacao: 'set', id: 'unico', campo: 'quem', valor: 'maria e joao' })
    assert.equal(ok.acao, 'atualizada')
    await assert.rejects(
      repo.call('req_map_row', { operacao: 'set', id: 'repetido', campo: 'quem', valor: 'ana' }),
      (error) => {
        assert.match(error.message, /2 mapas/)
        assert.match(error.message, /features\/a\/familia\.md:\d+/)
        assert.match(error.message, /features\/a\/outro\.md:\d+/)
        return true
      },
    )
  } finally {
    await repo.cleanup()
  }
})

test('cenário de evento cita entidade sem virar persona; persona inventada é acusada', async () => {
  const base = {
    'domain/personas/maria.md': '# personas\n\n## `maria`\n\nmotorista\n',
    'domain/entities/estradas-e-trechos.md': '# entidades\n\n## `pr-444`\n\nrodovia\n',
    'domain/cenarios/maria.md': [
      '# cenários',
      '',
      '## `pr-444-fechada-no-km-21`',
      '',
      '**quem.** evento — atinge `maria` e qualquer pessoa na `pr-444`',
      '**onde.** `pr-444`',
      '**o que acontece.** a estrada fechou',
      '**o que se espera.** recalcular',
      '',
    ].join('\n'),
  }
  const repo = await fixture(base)
  try {
    const ok = await repo.call('req_validate', {})
    assert.doesNotMatch(ok.avisos.join('\n'), /persona `pr-444`/)
    assert.doesNotMatch(ok.avisos.join('\n'), /persona `maria`/)
    const review = await repo.call('req_review', { acao: 'diagnostico' })
    assert.doesNotMatch(review.cobertura.personasCitadasNaoDefinidas.join('\n'), /`pr-444`/)

    const repo2 = await fixture({
      ...base,
      'domain/cenarios/maria.md': [
        '# cenários',
        '',
        '## `cenario-inventado`',
        '',
        '**quem.** evento — atinge `fulano`',
        '**onde.** casa',
        '**o que acontece.** algo',
        '**o que se espera.** nada',
        '',
      ].join('\n'),
    })
    try {
      const bad = await repo2.call('req_validate', {})
      assert.match(bad.avisos.join('\n'), /persona `fulano`/)
      const badReview = await repo2.call('req_review', { acao: 'diagnostico' })
      assert.match(badReview.cobertura.personasCitadasNaoDefinidas.join('\n'), /`fulano`/)
    } finally {
      await repo2.cleanup()
    }
  } finally {
    await repo.cleanup()
  }
})

test('req_doc_edit dentro de card aponta para req_card_edit', async () => {
  const repo = await fixture({
    'features/planejar/familia.md': '# planejar\n\n## `a`\n\n**história.** a.\n**sai.** a.\n',
  })
  try {
    await assert.rejects(
      repo.call('req_doc_edit', { arquivo: 'features/planejar/familia.md', ancora: 'história', operacao: 'append', novo: 'x' }),
      /pertence ao card `a`.*req_card_edit/,
    )
  } finally {
    await repo.cleanup()
  }
})

test('move não duplica corpo nem inventa mapa no arquivo do card', async () => {
  const repo = await fixture({
    'features/planejar/familia.md': [
      '# planejar',
      '',
      '## `comparar-rotas`',
      '',
      '**história.** h.',
      '**sai.** s.',
      '',
      '## Mapa da família',
      '',
      '| feature | quem | flags | depende |',
      '|---|---|---|---|',
      '| `comparar-rotas` | maria | — | — |',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('req_feature_move', {
      id: 'comparar-rotas',
      origem: 'features/planejar/familia.md',
      destino: 'features/planejar/comparar-rotas.md',
    })
    assert.equal(result.acao, 'movida')
    const dest = await repo.read('features/planejar/comparar-rotas.md')
    assert.equal((dest.match(/\*\*história\.\*\*/g) ?? []).length, 1)
    assert.doesNotMatch(dest, /## Mapa da família/)
    const family = await repo.read('features/planejar/familia.md')
    assert.match(family, /\| `comparar-rotas` \| maria \| — \| — \|/)
  } finally {
    await repo.cleanup()
  }
})
