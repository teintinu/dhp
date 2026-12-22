import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture, baseFiles } from './helpers.js'

const DIAGRAM_ENTITY = [
  '# `pedido-diagramado`',
  '',
  '> pedido diagramado',
  '',
  '**tabela.** pedidos.pedido_diagramado',
  '',
  '## campos',
  '',
  '| campo | tipo | obrigatório | o que guarda | validação |',
  '|---|---|---|---|---|',
  '| `id-do-pedido-diagramado` | `PedidoDiagramadoId` | sim | identificador | imutável |',
  '',
  '## diagrama',
  '',
  '```mermaid',
  'flowchart LR',
  '  pedido --> pagamento',
  '```',
  '',
  '```text',
  '## `secao-falsa`',
  '**campo.** valor falso',
  '| a | b |',
  '|---|---|',
  '| x | y |',
  '!! marca falsa',
  '`inexistente`',
  'React e SQL',
  '```',
  '',
  '## referências',
  '',
  '- `pedido-diagramado` — este artefato descreve a entidade',
  '',
].join('\n')

test('diagramas Mermaid/ASCII em artefatos 02 não viram seção, campo, tabela, marca ou referência', async () => {
  const files = baseFiles()
  files['02-architect/pedidos/entities/diagrama.md'] = DIAGRAM_ENTITY
  const repo = await fixture(files)
  try {
    const art = await repo.call('arch_get', { id: 'pedido-diagramado', tipo: 'entities' })
    assert.equal(art.corpo.includes('flowchart LR'), true)
    assert.equal(art.corpo.includes('## `secao-falsa`'), true)
    const names = await repo.call('arch_list', { tipo: 'entities' })
    assert.equal(names.itens.some((item) => item.id === 'secao-falsa'), false)
    const marcas = await repo.call('arch_marca')
    assert.equal(marcas.total, 0)
    const validation = await repo.call('arch_validate')
    assert.equal(validation.erros.some((item) => /secao-falsa|inexistente|React|SQL|marca falsa/.test(String(item))), false)
    assert.equal(validation.avisos.some((item) => /secao-falsa|inexistente|React|SQL|marca falsa/.test(String(item))), false)
  } finally {
    await repo.cleanup()
  }
})

test('diagrama em feature de 01-gather é preservado em arch_requirements', async () => {
  const repo = await fixture({
    ...baseFiles(),
    '01-gather/02-features/01-pedidos/01-comprar.md': [
      '# pedidos',
      '',
      '> resumo',
      '',
      '## `comprar`',
      '',
      '**história.** cliente quer comprar.',
      '',
      '```mermaid',
      'flowchart LR',
      '  cliente --> pedido',
      '```',
      '',
    ].join('\n'),
  })
  try {
    const block = await repo.call('arch_requirements', { id: 'comprar' })
    assert.match(block.corpo, /flowchart LR/)
  } finally {
    await repo.cleanup()
  }
})
