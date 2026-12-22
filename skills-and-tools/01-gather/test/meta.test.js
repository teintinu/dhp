import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './helpers.js'

const META = '```\nImportância: 1\nPrioridade : 1\n```'

test('arquivo sem resumo e sem bloco de revisão gera aviso', async () => {
  const repo = await fixture({
    'features/x/f.md': '# família\n\n## `a`\n\n**história.** h\n**sai.** s\n',
  })
  try {
    const status = await repo.call('req_status')
    assert.ok(status.avisos >= 2)
  } finally {
    await repo.cleanup()
  }
})

test('req_meta normaliza removendo o bloco Importância/Prioridade legado', async () => {
  const repo = await fixture({
    'features/x/f.md': '# família\n\n> resumo da família\n\n```\nImportância: 1\nPrioridade : 1\n```\n\n## `a`\n\n**história.** h\n**sai.** s\n',
  })
  try {
    const result = await repo.call('req_meta', { acao: 'normalizar' })
    assert.equal(result.arquivos, 1)
    const text = await repo.read('features/x/f.md')
    assert.equal(text.includes('Importância'), false)
    assert.equal(text.includes('Prioridade'), false)

    const list = await repo.call('req_meta')
    const card = list.itens.find((item) => item.id === 'a')
    assert.equal(card.tipo, 'feature')
    assert.equal(card.descricao, '')

    const validation = await repo.call('req_validate')
    assert.equal(validation.erros.length, 0)
  } finally {
    await repo.cleanup()
  }
})

test('req_meta define a descrição por identificador e recusa peso manual', async () => {
  const repo = await fixture({
    'features/a/01-a.md': '# a\n\n> a\n\n## `a-card`\n> descrição a\n\n**história.** h\n**sai.** s\n',
    'features/b/02-b.md': '# b\n\n> b\n\n## `b-card`\n> descrição b\n\n**história.** h\n**sai.** s\n',
  })
  try {
    const result = await repo.call('req_meta', { acao: 'definir', arquivo: 'features/b/02-b.md', id: 'b-card', descricao: 'descrição nova' })
    assert.equal(result.descricao, 'descrição nova')
    const text = await repo.read('features/b/02-b.md')
    assert.match(text, /> descrição nova/)
    assert.equal(text.includes('Importância'), false)

    const list = await repo.call('req_meta')
    const card = list.itens.find((item) => item.id === 'b-card')
    assert.equal(card.descricao, 'descrição nova')
    assert.equal(card.origemOrdem, 'prefixo numérico do arquivo')
    await assert.rejects(() => repo.call('req_meta', { acao: 'definir', arquivo: 'features/b/02-b.md', id: 'b-card', prioridade: 3, importancia: 2 }), /peso não existe mais/)
  } finally {
    await repo.cleanup()
  }
})

test('req_meta converte prioridade e importância do formato antigo', async () => {
  const repo = await fixture({
    'features/a/a.md': '# a\n\n> a\n\n**prioridade.** 4\n**importância.** 2\n',
  })
  try {
    const result = await repo.call('req_meta', { acao: 'normalizar' })
    assert.equal(result.arquivos, 1)
    const text = await repo.read('features/a/a.md')
    assert.equal(text.includes('**prioridade.**'), false)
    assert.equal(text.includes('Importância:'), false)
  } finally {
    await repo.cleanup()
  }
})

test('req_meta escreve o resumo como segunda linha', async () => {
  const repo = await fixture({
    'product/ctx.md': '# contexto\n\nsem resumo\n',
  })
  try {
    await repo.call('req_meta', { acao: 'resumo', arquivo: 'product/ctx.md', resumo: 'por que o produto existe' })
    const text = await repo.read('product/ctx.md')
    assert.match(text, /^# contexto\n\n> por que o produto existe/m)
  } finally {
    await repo.cleanup()
  }
})

test('req_marca lista marcas inline por ordem do arquivo e conclui preservando o texto anterior', async () => {
  const repo = await fixture({
    'features/a/01-alta.md': '# alta\n\n> alta\n\n## `alta`\n> alta\n\nA permissão está correta @@ conferir permissão\n## texto com espaço não é marca\n',
    'features/b/02-baixa.md': '# baixa\n\n> baixa\n\n## `baixa`\n> baixa\n\nA lista precisa virar mapa !! trocar a lista por mapa\n',
  })
  try {
    const listed = await repo.call('req_marca')
    assert.equal(listed.total, 2)
    assert.equal(listed.itens[0].marca, 'conferir permissão')
    assert.ok(listed.itens[0].peso > listed.itens[1].peso)
    assert.equal(listed.itens[0].origemPeso, 'prefixo numérico do arquivo')

    const target = listed.itens[0]
    const done = await repo.call('req_marca', { acao: 'concluir', arquivo: target.arquivo, linha: target.linha })
    assert.equal(done.cumprida, 'conferir permissão')

    const remaining = await repo.call('req_marca')
    assert.equal(remaining.total, 1)
    const text = await repo.read(target.arquivo)
    assert.equal(text.includes('@@'), false)
    assert.match(text, /A permissão está correta/)
    assert.match(text, /## texto com espaço não é marca/)
  } finally {
    await repo.cleanup()
  }
})

test('## sem espaço depois de texto é marca e ### não é', async () => {
  const repo = await fixture({
    'features/a/a.md': '# a\n\n> a\n\nO preço precisa subir ##revisar preço\n### título\n',
  })
  try {
    const listed = await repo.call('req_marca')
    assert.equal(listed.total, 1)
    assert.equal(listed.itens[0].marca, 'revisar preço')
  } finally {
    await repo.cleanup()
  }
})

test('req_revisao grava hash, não toca documento e lista diff real', async () => {
  const repo = await fixture({
    'features/a/a.md': `# a\n\n> a\n\n${META}\n`,
    'features/b/b.md': `# b\n\n> b\n\n${META}\n`,
  })
  try {
    const before = await repo.read('features/a/a.md')
    const started = await repo.call('req_revisao', { acao: 'iniciar' })
    assert.equal(started.iniciada, true)
    assert.equal(started.total, 2)
    assert.equal(await repo.read('features/a/a.md'), before)
    assert.equal(await repo.exists('tmp/01-gather/revisao.json'), true)

    await repo.write('features/a/a.md', before.replace('> a', '> a revisado'))

    const estado = await repo.call('req_revisao', { acao: 'diff' })
    assert.deepEqual(estado.alterados.map(item => item.arquivo), ['features/a/a.md'])
    assert.ok(estado.semAlteracao.includes('features/b/b.md'))

    const concluded = await repo.call('req_revisao', { acao: 'concluir' })
    assert.equal(concluded.concluida, true)
    assert.deepEqual(concluded.alterados.map(item => item.arquivo), ['features/a/a.md'])
    assert.ok(concluded.semAlteracao.includes('features/b/b.md'))
    assert.match(await repo.read('features/a/a.md'), /> a revisado/)

    const after = await repo.call('req_revisao', { acao: 'diff' })
    assert.deepEqual(after.alterados, [])
  } finally {
    await repo.cleanup()
  }
})

test('req_revisao iniciar sem sessão não perde o estado', async () => {
  const repo = await fixture({
    'features/a/a.md': `# a\n\n> a\n\n${META}\n`,
  })
  try {
    await assert.rejects(() => repo.call('req_revisao', { acao: 'concluir' }))
    const started = await repo.call('req_revisao', { acao: 'iniciar' })
    assert.equal(started.total, 1)
    const again = await repo.call('req_revisao', { acao: 'iniciar' })
    assert.equal(again.jaIniciada, true)
    await repo.call('req_revisao', { acao: 'concluir' })
  } finally {
    await repo.cleanup()
  }
})

test('req_meta lista descrição e mantém a ordem pelo prefixo do arquivo', async () => {
  const repo = await fixture({
    'features/a/03-f.md': '# f\n\n> f\n\n## `x`\n> descrição inicial\n\n**história.** h\n**sai.** s\n',
    'features/a/01-g.md': '# g\n\n> g\n\n## `y`\n> descrição y\n\n**história.** h\n**sai.** s\n',
  })
  try {
    const listed = await repo.call('req_meta')
    const card = listed.itens.find((item) => item.id === 'x')
    assert.equal(card.tipo, 'feature')
    assert.equal(card.descricao, 'descrição inicial')
    assert.equal(card.origemOrdem, 'prefixo numérico do arquivo')
    const ordered = listed.itens.filter((item) => ['x', 'y'].includes(item.id))
    assert.deepEqual(ordered.map((item) => item.id), ['y', 'x'])

    await repo.call('req_meta', { acao: 'definir', arquivo: 'features/a/03-f.md', id: 'x', descricao: 'nova descrição' })
    const text = await repo.read('features/a/03-f.md')
    assert.match(text, /> nova descrição/)
    assert.equal(text.includes('Importância'), false)
  } finally {
    await repo.cleanup()
  }
})

test('req_identificadores é obsoleto e não cria tmp-revisao.txt', async () => {
  const repo = await fixture({
    'features/a/f.md': '# f\n\n> f\n\n## `x`\n> descrição x\n\n**história.** h\n**sai.** s\n',
  })
  try {
    const out = await repo.call('req_identificadores')
    assert.equal(out.obsoleto, true)
    assert.equal(out.use, 'req_ordenar')
    assert.equal(await repo.exists('tmp/01-gather/tmp-revisao.txt'), false)
  } finally {
    await repo.cleanup()
  }
})

test('req_ordenar renumerar devolve o plano sem gravar com dry_run', async () => {
  const repo = await fixture({
    'features/a/01-a.md': '# a\n\n> a\n\n## `a`\n> a\n\n**história.** h\n**sai.** s\n',
    'features/a/03-c.md': '# c\n\n> c\n\n## `c`\n> c\n\n**história.** h\n**sai.** s\n',
  })
  try {
    const result = await repo.call('req_ordenar', { acao: 'renumerar', pasta: 'features/a', dry_run: true })
    assert.equal(result.dry_run, true)
    assert.deepEqual(result.itens.map((item) => item.para), ['01-a.md', '02-c.md'])
    assert.equal(await repo.exists('features/a/03-c.md'), true)
    assert.equal(await repo.exists('features/a/02-c.md'), false)
  } finally {
    await repo.cleanup()
  }
})

test('req_identificadores é obsoleto mesmo fora do preset 01-gather', async () => {
  const repo = await fixture({}, { config: { identifiers: false } })
  try {
    const out = await repo.call('req_identificadores')
    assert.equal(out.obsoleto, true)
    assert.equal(out.use, 'req_ordenar')
  } finally {
    await repo.cleanup()
  }
})

test('req_identificadores obsoleto ignora filtros antigos', async () => {
  const repo = await fixture({
    'features/a/f.md': '# f\n\n> f\n\n## `x`\n> descrição x\n\n**história.** h\n**sai.** s\n',
  })
  try {
    const out = await repo.call('req_identificadores', { acao: 'aplicar', tipos: ['cenario'] })
    assert.equal(out.obsoleto, true)
    assert.equal(out.use, 'req_ordenar')
    assert.equal(await repo.exists('tmp/01-gather/tmp-revisao.txt'), false)
  } finally {
    await repo.cleanup()
  }
})
