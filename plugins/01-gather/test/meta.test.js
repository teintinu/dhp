import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './helpers.js'

test('arquivo sem resumo, prioridade e importância gera aviso', async () => {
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

test('req_meta normaliza prioridade e importância com 1', async () => {
  const repo = await fixture({
    'features/x/f.md': '# família\n\n> resumo da família\n\n## `a`\n\n**história.** h\n**sai.** s\n',
  })
  try {
    const result = await repo.call('req_meta', { acao: 'normalizar' })
    assert.equal(result.normalizados, 1)
    const text = await repo.read('features/x/f.md')
    assert.match(text, /\*\*prioridade\.\*\* 1/)
    assert.match(text, /\*\*importância\.\*\* 1/)
    assert.ok(text.indexOf('> resumo da família') < text.indexOf('**prioridade.**'))

    const list = await repo.call('req_meta')
    assert.equal(list.itens[0].produto, 1)
    assert.equal(list.itens[0].resumo, 'resumo da família')

    const validation = await repo.call('req_validate')
    assert.equal(validation.erros.length, 0)
  } finally {
    await repo.cleanup()
  }
})

test('req_meta define prioridade e importância e ordena pelo produto', async () => {
  const repo = await fixture({
    'features/a/a.md': '# a\n\n> a\n\n**prioridade.** 1\n**importância.** 1\n',
    'features/b/b.md': '# b\n\n> b\n\n**prioridade.** 1\n**importância.** 1\n',
  })
  try {
    await repo.call('req_meta', { acao: 'definir', arquivo: 'features/b/b.md', prioridade: 3, importancia: 2 })
    const list = await repo.call('req_meta')
    assert.equal(list.itens[0].arquivo, 'features/b/b.md')
    assert.equal(list.itens[0].produto, 6)
    const text = await repo.read('features/b/b.md')
    assert.match(text, /\*\*prioridade\.\*\* 3/)
    assert.match(text, /\*\*importância\.\*\* 2/)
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

test('req_prompts lista !! e @@ por peso e conclui removendo a linha', async () => {
  const repo = await fixture({
    'features/a/a.md': '# a\n\n> a\n\n**prioridade.** 1\n**importância.** 1\n\n!! trocar a lista por mapa\n',
    'features/b/b.md': '# b\n\n> b\n\n**prioridade.** 5\n**importância.** 2\n\n@@ conferir permissão\n## texto com espaço não é prompt\n',
  })
  try {
    const listed = await repo.call('req_prompts')
    assert.equal(listed.total, 2)
    assert.equal(listed.itens[0].prompt, 'conferir permissão')
    assert.equal(listed.itens[0].peso, 10)

    const done = await repo.call('req_prompts', { acao: 'concluir', arquivo: 'features/b/b.md', linha: listed.itens[0].linha })
    assert.equal(done.concluido, 'conferir permissão')

    const remaining = await repo.call('req_prompts')
    assert.equal(remaining.total, 1)
    const text = await repo.read('features/b/b.md')
    assert.equal(text.includes('@@'), false)
    assert.match(text, /## texto com espaço não é prompt/)
  } finally {
    await repo.cleanup()
  }
})

test('## sem espaço é prompt e ### não é', async () => {
  const repo = await fixture({
    'features/a/a.md': '# a\n\n> a\n\n##revisar preço\n### título\n',
  })
  try {
    const listed = await repo.call('req_prompts')
    assert.equal(listed.total, 1)
    assert.equal(listed.itens[0].prompt, 'revisar preço')
  } finally {
    await repo.cleanup()
  }
})
