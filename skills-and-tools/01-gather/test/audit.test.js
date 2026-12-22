import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './helpers.js'

const META = '> Importância: 1 Prioridade: 1'
const feature = (id = 'x') => [
  `## \`${id}\``,
  `> problema de ${id}`,
  META,
  '',
  '**história.** h',
  '**quem usa.** u',
  '**entra.** e',
  '**sai.** s',
  '',
].join('\n')

test('product/ tem só produto.md e glossary.md; produto.md não precisa de card', async () => {
  const repo = await fixture({
    'product/produto.md': '# produto\n\n> qual problema existe\n\n## problema\n\nA pessoa não fecha a conta.\n',
    'product/glossary.md': '# glossário\n\n> termos\n\n## `condutor`\n> quem conduz\n\n**rótulo.** condutor\n**definição.** quem conduz\n**sinônimos.** —\n**especializa.** —\n',
    'product/precos.md': '# preços\n\n> planos\n\n| plano | preço |\n|---|---|\n| pro | R$ 9 |\n',
    'features/a/f.md': `# a\n\n> a\n\n${feature()}\n## fora de escopo\n\n- nada\n`,
  })
  try {
    const v = await repo.call('req_validate')
    const joined = v.erros.join('\n')
    assert.ok(v.erros.length >= 1)
    assert.ok(v.erros.every(item => item.startsWith('product/precos.md')))
    assert.match(joined, /arquivo fora do contrato de product\//)
    assert.match(joined, /remova o arquivo/)
  } finally {
    await repo.cleanup()
  }
})

test('auditoria recusa seção numerada, versão, fase, índice, anexo, mapa manual e glossário paralelo', async () => {
  const repo = await fixture({
    'product/produto.md': [
      '# Produto PRD',
      '',
      '> problema',
      '',
      '## 1. Problema',
      '',
      'Versão 2 do roadmap; fase 3; NPS de 40.',
      '',
      '## Índice',
      '',
      '- problema',
      '',
      '## Anexos',
      '',
      'conteúdo',
      '',
      '[Próximo](outro.md)',
      '',
      '## Mapa da família',
      '',
      '| feature | quem |',
      '|---|---|',
      '',
      '## Glossário',
      '',
      'termo solto',
      '',
    ].join('\n'),
  })
  try {
    const v = await repo.call('req_validate')
    const joined = v.erros.join('\n')
    assert.match(joined, /numeração de seção/)
    assert.match(joined, /título de PRD\/SPEC/)
    assert.match(joined, /versão, changelog ou lápide/)
    assert.match(joined, /fase, release, marco ou sprint/)
    assert.match(joined, /índice, sumário ou guia de leitura/)
    assert.match(joined, /anexo/)
    assert.match(joined, /navegação anterior\/próximo/)
    assert.match(joined, /mapa escrito à mão/)
    assert.match(joined, /glossário paralelo/)

    const report = await repo.call('req_audit', { detalhe: 'completo' })
    assert.match(report.invariante, /qual problema existe/)
    assert.equal(report.porGravidade.erro > 0, true)
    assert.ok(report.achados.every(item => item.regra && item.destino))
    assert.ok(report.testeDePertinencia.length === 3)
  } finally {
    await repo.cleanup()
  }
})

test('fora de escopo aparece uma vez por família e repetir é erro', async () => {
  const repo = await fixture({
    'features/a/f.md': `# a\n\n> a\n\n${feature('x')}\n## fora de escopo\n\n- nada\n\n${feature('y')}\n## fora de escopo\n\n- também nada\n`,
  })
  try {
    const v = await repo.call('req_validate')
    assert.ok(v.erros.some(item => /fora de escopo repetido na família/.test(item)))
  } finally {
    await repo.cleanup()
  }
})

test('req_audit aponta solução sem alterar o arquivo e mantém pricing de integração', async () => {
  const repo = await fixture({
    'product/produto.md': '# produto\n\n> problema\n\n## problema\n\nO SDK React resolve.\n',
    'features/a/f.md': `# a\n\n> a\n\n${feature()}\n## fora de escopo\n\n- nada\n`,
    'features/integrations/i.md': [
      '# `integracao-provedor`',
      '',
      '> provedor',
      '',
      '## descrição',
      '',
      'd',
      '',
      '## url',
      '',
      '- https://example.com',
      '',
      '## pricing',
      '',
      'R$ 1 por requisição',
      '',
      '## licenciamento',
      '',
      'l',
      '',
      '## features relacionadas',
      '',
      '- `x`',
      '',
      '**camada.** ambos',
      '',
    ].join('\n'),
  })
  try {
    const before = await repo.read('product/produto.md')
    const report = await repo.call('req_audit')
    assert.ok(report.achados.some(item => item.regra === 'linguagem-de-solucao'))
    assert.equal(await repo.read('product/produto.md'), before)
    const v = await repo.call('req_validate')
    assert.equal(v.erros.some(item => /preço/.test(item)), false)
  } finally {
    await repo.cleanup()
  }
})

test('índice de domínio não é confundido com índice de documento', async () => {
  const repo = await fixture({
    'criteria/c.md': '# critério\n\n> c\n\n## `custo-apurado`\n> decide\n\n**o que decide.** o que conta como real\n**entradas consideradas.** nota e recibo\n**resultado.** classifica\n\n## Índice de apuração\n\nquanto do custo tem lastro documental.\n',
    'features/a/f.md': `# a\n\n> a\n\n${feature()}\n## fora de escopo\n\n- nada\n`,
  })
  try {
    const report = await repo.call('req_audit', { detalhe: 'completo' })
    assert.equal(report.achados.some(item => item.regra === 'indice'), false)
  } finally {
    await repo.cleanup()
  }
})
