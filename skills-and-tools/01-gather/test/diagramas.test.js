import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './helpers.js'

test('diagramas Mermaid/ASCII em cerca de código são preservados e ignorados pela validação, marcas e cards', async () => {
  const repo = await fixture({
    'features/a/f.md': [
      '# família',
      '',
      '> resumo da família',
      '',
      '## `x`',
      '> descrição de x',
      '',
      '**história.** pessoa quer algo.',
      '**entra.** dado.',
      '**sai.** resultado.',
      '',
      '## Diagrama',
      '',
      '```mermaid',
      'flowchart LR',
      '  A["## `falso`"] --> B["React e SQL"]',
      '  A --> C["!! marca falsa"]',
      '```',
      '',
      '```text',
      '## `outro-falso`',
      '**campo.** valor falso',
      '> Importância: 9 Prioridade: 9',
      '```',
      '',
    ].join('\n'),
  })
  try {
    const block = await repo.call('req_get', { id: 'x' })
    assert.match(block.corpo, /flowchart LR/)
    await assert.rejects(() => repo.call('req_get', { id: 'falso' }), /não encontrado|carta|bloco/i)
    await assert.rejects(() => repo.call('req_get', { id: 'outro-falso' }), /não encontrado|carta|bloco/i)
    const marcas = await repo.call('req_marca')
    assert.equal(marcas.total, 0)
    const validation = await repo.call('req_validate')
    assert.equal(validation.erros.some((item) => /falso|React|SQL|Importância/.test(String(item))), false)
    const audit = await repo.call('req_audit', { detalhe: 'completo' })
    assert.equal(audit.achados.some((item) => /React|SQL|falso/i.test(`${item.trecho} ${item.motivo}`)), false)
  } finally {
    await repo.cleanup()
  }
})
