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

test('req_meta normaliza com o bloco Importância/Prioridade 1', async () => {
  const repo = await fixture({
    'features/x/f.md': '# família\n\n> resumo da família\n\n## `a`\n\n**história.** h\n**sai.** s\n',
  })
  try {
    const result = await repo.call('req_meta', { acao: 'normalizar' })
    assert.equal(result.arquivos, 1)
    const text = await repo.read('features/x/f.md')
    assert.equal(text.includes('```Importância'), false)
    assert.equal(text.includes('Prioridade : 1\n```'), false)
    assert.match(text, /> Importância: 1 Prioridade: 1/)

    const list = await repo.call('req_meta')
    const card = list.itens.find((item) => item.id === 'a')
    assert.equal(card.produto, 1)
    assert.equal(card.descricao, '')
    assert.match(text, /> Importância: 1 Prioridade: 1/)

    const validation = await repo.call('req_validate')
    assert.equal(validation.erros.length, 0)
  } finally {
    await repo.cleanup()
  }
})

test('req_meta define valores por identificador e ordena pelo produto', async () => {
  const repo = await fixture({
    'features/a/a.md': '# a\n\n> a\n\n## `a-card`\n> descrição a\n> Importância: 1 Prioridade: 1\n\n**história.** h\n',
    'features/b/b.md': '# b\n\n> b\n\n## `b-card`\n> descrição b\n> Importância: 1 Prioridade: 1\n\n**história.** h\n',
  })
  try {
    await repo.call('req_meta', { acao: 'definir', arquivo: 'features/b/b.md', id: 'b-card', prioridade: 3, importancia: 2 })
    const list = await repo.call('req_meta')
    assert.equal(list.itens[0].id, 'b-card')
    assert.equal(list.itens[0].produto, 6)
    const text = await repo.read('features/b/b.md')
    assert.match(text, /Importância: 2 Prioridade: 3/)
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

test('req_marca lista marcas inline por peso e conclui preservando o texto anterior', async () => {
  const repo = await fixture({
    'features/a/a.md': '# a\n\n> a\n\n## `baixa`\n> baixa\n> Importância: 1 Prioridade: 1\n\nA lista precisa virar mapa !! trocar a lista por mapa\n',
    'features/b/b.md': '# b\n\n> b\n\n## `alta`\n> alta\n> Importância: 2 Prioridade: 5\n\nA permissão está correta @@ conferir permissão\n## texto com espaço não é marca\n',
  })
  try {
    const listed = await repo.call('req_marca')
    assert.equal(listed.total, 2)
    assert.equal(listed.itens[0].marca, 'conferir permissão')
    assert.equal(listed.itens[0].peso, 10)
    assert.equal(listed.itens[0].origemPeso, 'importância × prioridade')

    const done = await repo.call('req_marca', { acao: 'concluir', arquivo: 'features/b/b.md', linha: listed.itens[0].linha })
    assert.equal(done.cumprida, 'conferir permissão')

    const remaining = await repo.call('req_marca')
    assert.equal(remaining.total, 1)
    const text = await repo.read('features/b/b.md')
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

test('req_meta lista e define prioridade por identificador', async () => {
  const repo = await fixture({
    'features/a/f.md': `# f\n\n> f\n\n${META}\n\n## \`x\`\n> descrição inicial\n> Importância: 1 Prioridade: 1\n\n**história.** h\n`,
  })
  try {
    const listed = await repo.call('req_meta')
    const card = listed.itens.find((item) => item.id === 'x')
    assert.equal(card.tipo, 'feature')
    assert.equal(card.descricao, 'descrição inicial')

    await repo.call('req_meta', { acao: 'definir', arquivo: 'features/a/f.md', id: 'x', prioridade: 4, importancia: 2, descricao: 'nova descrição' })
    const text = await repo.read('features/a/f.md')
    assert.match(text, /> nova descrição\n> Importância: 2 Prioridade: 4/)
  } finally {
    await repo.cleanup()
  }
})

test('req_identificadores gera tmp-revisao.txt, aplica e apaga o arquivo', async () => {
  const repo = await fixture({
    'features/a/f.md': '# f\n\n> f\n\n## `x`\n> descrição x\n> Importância: 1 Prioridade: 1\n\n**história.** h\n\n## `yy`\n> descrição y\n> Importância: 1 Prioridade: 1\n\n**história.** h\n',
  })
  try {
    const opened = await repo.call('req_identificadores')
    assert.equal(opened.identificadores, 2)
    const file = await repo.read('tmp/01-gather/tmp-revisao.txt')
    assert.match(file, /## Problemas encontrados/)
    assert.match(file, /## O que eu recomendo/)
    assert.match(file, /^importancia,prioridade,tipo,identificador,descricao-identificador$/m)
    assert.match(file, /^ +1, +1,feature *,x +,descrição x$/m)
    assert.match(file, /^ +1, +1,feature *,yy +,descrição y$/m)

    await repo.write('tmp/01-gather/tmp-revisao.txt', file.replace(/^ +1, +1,feature *,x +,.*$/m, '   2,   4,feature,x ,descrição nova'))
    const applied = await repo.call('req_identificadores', { acao: 'aplicar' })
    assert.equal(applied.aplicados, 2)
    assert.equal(applied.naoEncontrados, 0)

    const text = await repo.read('features/a/f.md')
    assert.match(text, /> descrição nova\n> Importância: 2 Prioridade: 4/)
    assert.equal(await repo.exists('tmp/01-gather/tmp-revisao.txt'), false)
    await assert.rejects(() => repo.call('req_identificadores', { acao: 'aplicar' }))
  } finally {
    await repo.cleanup()
  }
})

test('req_identificadores aponta identificador inexistente', async () => {
  const repo = await fixture({
    'features/a/f.md': '# f\n\n> f\n\n## `x`\n> descrição x\n> Importância: 1 Prioridade: 1\n',
  })
  try {
    await repo.call('req_identificadores')
    const file = await repo.read('tmp/01-gather/tmp-revisao.txt')
    await repo.write('tmp/01-gather/tmp-revisao.txt', file.replace('\n## Identificadores sem peso', '   1,   1,feature,nao-existe,nada\n\n## Identificadores sem peso'))
    const applied = await repo.call('req_identificadores', { acao: 'aplicar' })
    assert.equal(applied.naoEncontrados, 1)
    assert.ok(applied.erros.some((error) => error.id === 'nao-existe'))
  } finally {
    await repo.cleanup()
  }
})

test('req_identificadores recusa fora do preset 01-gather', async () => {
  const repo = await fixture({}, { config: { identifiers: false } })
  try {
    await assert.rejects(() => repo.call('req_identificadores'), /preset 01-gather/)
  } finally {
    await repo.cleanup()
  }
})

test('req_identificadores revisa todos por padrão e aceita filtro de tipo', async () => {
  const repo = await fixture({
    'features/a/f.md': '# f\n\n> f\n\n## `feature-x`\n> descrição da feature\n> Importância: 1 Prioridade: 1\n\n**história.** h\n',
    'domain/cenarios/c.md': '# cenários\n\n> c\n\n## `cenario-x`\n> descrição do cenário\n> Importância: 1 Prioridade: 1\n\n**quem.** `maria`\n',
    'domain/test-cases/t.md': '# testes\n\n> t\n\n## `caso-x`\n> descrição do caso\n> Importância: 1 Prioridade: 1\n\ncenário: `cenario-x`\n',
  })
  try {
    const padrao = await repo.call('req_identificadores')
    assert.equal(padrao.identificadores, 3)
    const file = await repo.read('tmp/01-gather/tmp-revisao.txt')
    assert.match(file, /feature-x/)
    assert.match(file, /caso-x/)
    assert.match(file, /cenario-x/)

    const cenario = await repo.call('req_identificadores', { tipos: ['cenario'] })
    assert.equal(cenario.identificadores, 1)
    const fileCenario = await repo.read('tmp/01-gather/tmp-revisao.txt')
    assert.match(fileCenario, /cenario-x/)
    assert.equal(fileCenario.includes('feature-x'), false)
  } finally {
    await repo.cleanup()
  }
})

test('req_identificadores coloca problemas no topo e recomenda o que fazer', async () => {
  const repo = await fixture({
    'features/a/f.md': '# f\n\n> f\n\n## `boa`\n> motivo claro\n> Importância: 1 Prioridade: 1\n\n**história.** h\n\n## `ruim`\n> Ela abre o aplicativo à noite.\n> Importância: 1 Prioridade: 1\n\n**história.** h\n\n## `sem`\n> Importância: 1 Prioridade: 1\n\n**história.** h\n',
    'domain/personas/ana.md': '# `ana`\n> Exemplo de usuário motorista.\n> Importância: 1 Prioridade: 1\n\n## quem é\n\nMotorista.\n',
    'domain/personas/bia.md': '# `bia`\n> Exemplo de usuário motorista.\n> Importância: 1 Prioridade: 1\n\n## quem é\n\nMotorista.\n',
  })
  try {
    const opened = await repo.call('req_identificadores')
    assert.ok(opened.comProblema >= 2)
    assert.equal(opened.personasRepetidas, 1)
    const file = await repo.read('tmp/01-gather/tmp-revisao.txt')
    assert.match(file, /## Problemas encontrados/)
    assert.match(file, /sem descrição/)
    assert.match(file, /papel parecido/)
    const rows = file.split('\n').filter((line) => /^ +\d+,/.test(line))
    assert.ok(rows[0].includes('sem'))
    assert.ok(rows.some((line) => line.includes('ruim')))
  } finally {
    await repo.cleanup()
  }
})
