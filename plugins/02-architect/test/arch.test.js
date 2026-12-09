import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture, baseFiles, README } from './helpers.js'

test('projeto válido não tem erro de validação', async () => {
  const repo = await fixture(baseFiles())
  try {
    const result = await repo.call('arch_validate')
    assert.deepEqual(result.erros, [])
    assert.equal(result.totalErros, 0)
  } finally {
    await repo.cleanup()
  }
})

test('arch_status conta módulos, tipos e erros', async () => {
  const repo = await fixture(baseFiles())
  try {
    const status = await repo.call('arch_status')
    assert.equal(status.modulos, 3)
    assert.equal(status.porTipo.entities, 3)
    assert.equal(status.porTipo.types, 1)
    assert.equal(status.porTipo.processes, 1)
    assert.equal(status.erros, 0)
    assert.equal(status.total, 10)
  } finally {
    await repo.cleanup()
  }
})

test('query que escreve e referência quebrada são erro', async () => {
  const repo = await fixture({
    ...baseFiles(),
    '02-architect/pedidos/queries/errada.md': [
      '# `errada`',
      '',
      '> consulta que escreve',
      '',
      '**lê de.** `pedido`',
      '**escreve em.** `pedido`',
      '**devolve.** tudo',
      '',
    ].join('\n'),
    '02-architect/pedidos/statements/fantasma.md': [
      '# `fantasma`',
      '',
      '> comando que escreve no nada',
      '',
      '**recebe.** `x`',
      '**devolve.** nada',
      '**escreve em.** `inexistente`',
      '',
      '## entradas',
      '',
      '| nome | tipo | obrigatório | o que é | validação |',
      '|---|---|---|---|---|',
      '| `x` | `texto` | sim | algo | 1 a 10 caracteres |',
      '',
      '## efeito',
      '',
      'Nada.',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('arch_validate')
    assert.ok(result.erros.some((message) => message.includes('query não escreve')))
    assert.ok(result.erros.some((message) => message.includes('`inexistente` não existe')))
  } finally {
    await repo.cleanup()
  }
})

test('identificador duplicado no mesmo tipo é erro', async () => {
  const repo = await fixture({
    ...baseFiles(),
    '02-architect/contas/ui/tela-pedidos.md': [
      '# `tela-pedidos`',
      '',
      '> tela duplicada em outro módulo',
      '',
      '**papéis.** `cliente`',
      '',
      '## ações',
      '',
      '| ação | tipo | alvo | papel |',
      '|---|---|---|---|',
      '| ver | query | `listar-pedidos` | `cliente` |',
      '',
      '## mostra',
      '',
      '| bloco | de onde vem | como aparece |',
      '|---|---|---|',
      '| pedidos | `listar-pedidos` | lista |',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('arch_validate')
    assert.ok(result.erros.some((message) => message.includes('duplicado')))
  } finally {
    await repo.cleanup()
  }
})

test('ciclo é erro e módulo sem pasta é aviso', async () => {
  const repo = await fixture({
    '02-architect/README.md': README.replace('| `catalogo` | produtos | — | — |', '| `catalogo` | produtos | `pedidos` | — |'),
  })
  try {
    const result = await repo.call('arch_validate')
    assert.ok(result.erros.some((message) => message.includes('ciclo')))
    assert.ok(result.avisos.some((message) => message.includes('ainda sem pasta')))
  } finally {
    await repo.cleanup()
  }
})

test('entidade exige nome com a entidade, id tipado e referência tipada', async () => {
  const repo = await fixture({
    ...baseFiles(),
    '02-architect/pedidos/entities/quebrada.md': [
      '# `quebrada`',
      '',
      '> entidade fora do padrão',
      '',
      '**tabela.** pedidos.quebrada',
      '',
      '## campos',
      '',
      '| campo | tipo | obrigatório | o que guarda | validação |',
      '|---|---|---|---|---|',
      '| `id` | `texto` | sim | identificador | — |',
      '| `nome` | `texto` | sim | nome solto | — |',
      '| `ref-para-produto` | `texto` | sim | produto | precisa existir |',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('arch_validate')
    assert.ok(result.erros.some((message) => message.includes('precisa carregar a entidade')))
    assert.ok(result.erros.some((message) => message.includes('deve ser do tipo `ProdutoId`')))
    assert.ok(result.erros.some((message) => message.includes('sem validação')))
    assert.ok(result.erros.some((message) => message.includes('falta o campo de identificador') && message.includes('QuebradaId')))
  } finally {
    await repo.cleanup()
  }
})

test('tipo enum exige opções com descrição e ícone', async () => {
  const repo = await fixture({
    ...baseFiles(),
    '02-architect/pedidos/types/tipo-sem-opcoes.md': [
      '# `tipo-sem-opcoes`',
      '',
      '> tipo incompleto',
      '',
      '**base.** enum',
      '',
    ].join('\n'),
  })
  try {
    const result = await repo.call('arch_validate')
    assert.ok(result.erros.some((message) => message.includes('precisa de ## opções')))
  } finally {
    await repo.cleanup()
  }
})

test('arch_scaffold cria índice, regras e TODO', async () => {
  const repo = await fixture()
  try {
    const result = await repo.call('arch_scaffold')
    assert.deepEqual(result.criados.sort(), ['AGENTS.md', 'README.md', 'TODO.md'])
    assert.equal(await repo.exists('02-architect/README.md'), true)
    assert.equal(await repo.exists('02-architect/AGENTS.md'), true)
    const again = await repo.call('arch_scaffold')
    assert.deepEqual(again.criados, [])
  } finally {
    await repo.cleanup()
  }
})

test('arch_modules define módulo, dependência e dependência externa no README', async () => {
  const repo = await fixture({ '02-architect/README.md': README })
  try {
    const created = await repo.call('arch_modules', { acao: 'definir', modulo: 'cobranca', o_que_e: 'cobra o cliente', depende_de: ['pedidos'] })
    assert.equal(created.criado, true)
    const external = await repo.call('arch_modules', { acao: 'externo', dependencia: 'stripe', tipo: 'API', fornece: 'cobrança', quem_usa: ['cobranca'] })
    assert.deepEqual(external.quemUsa, ['cobranca'])
    const text = await repo.read('02-architect/README.md')
    assert.match(text, /\| `cobranca` \| cobra o cliente \| `pedidos` \| `stripe` \|/)
    assert.match(text, /\| `stripe` \| API \| cobrança \| `cobranca` \|/)
    assert.match(text, /^> arquitetura/m)
    const graph = await repo.call('arch_graph')
    assert.deepEqual(graph.ciclos, [])
    assert.ok(graph.ordem.indexOf('pedidos') < graph.ordem.indexOf('cobranca'))
  } finally {
    await repo.cleanup()
  }
})

test('arch_modules migra MODULES.md para README.md', async () => {
  const repo = await fixture({
    '02-architect/MODULES.md': [
      '# Módulos',
      '',
      '## Módulos',
      '',
      '| módulo | o que é | depende de | depende de fora |',
      '|---|---|---|---|',
      '| `pedidos` | registra | — | — |',
      '',
      '## Dependências externas',
      '',
      '| dependência | tipo | o que fornece | quem usa |',
      '|---|---|---|---|',
      '| — | — | — | — |',
      '',
    ].join('\n'),
  })
  try {
    const migrated = await repo.call('arch_modules', { acao: 'migrar' })
    assert.equal(migrated.modulos, 1)
    assert.equal(await repo.exists('02-architect/MODULES.md'), false)
    assert.match(await repo.read('02-architect/README.md'), /## Módulos/)
  } finally {
    await repo.cleanup()
  }
})

test('arch_write aceita dry_run e não grava', async () => {
  const repo = await fixture({ '02-architect/README.md': README })
  try {
    const result = await repo.call('arch_write', {
      tipo: 'entities',
      modulo: 'pedidos',
      id: 'rascunho',
      conteudo: '# `rascunho`\n\n> teste\n\n**tabela.** pedidos.rascunho\n\n## campos\n\n| campo | tipo | obrigatório | o que guarda | validação |\n|---|---|---|---|---|\n| `id-do-rascunho` | `RascunhoId` | sim | id | imutável |\n',
      dry_run: true,
    })
    assert.equal(result.seco, true)
    assert.equal(await repo.exists('02-architect/pedidos/entities/rascunho.md'), false)
  } finally {
    await repo.cleanup()
  }
})

test('arch_patch troca campo, acrescenta em seção e substitui trecho', async () => {
  const repo = await fixture(baseFiles())
  try {
    await repo.call('arch_patch', { id: 'processar-pedido', acao: 'campo', campo: 'duração', valor: 'horas' })
    let text = await repo.read('02-architect/pedidos/processes/processar-pedido.md')
    assert.match(text, /\*\*duração\.\*\* horas/)

    await repo.call('arch_patch', { id: 'processar-pedido', acao: 'append', secao: 'passos', valor: '| `cancelar` | cancela o pedido | — | `status` |' })
    text = await repo.read('02-architect/pedidos/processes/processar-pedido.md')
    assert.match(text, /`cancelar`/)

    await repo.call('arch_patch', { id: 'processar-pedido', acao: 'replace', trecho: 'leva o pedido de aberto a entregue', valor: 'leva o pedido de aberto a pago' })
    text = await repo.read('02-architect/pedidos/processes/processar-pedido.md')
    assert.match(text, /aberto a pago/)
  } finally {
    await repo.cleanup()
  }
})

test('arch_write_lote grava em lote e valida uma vez', async () => {
  const repo = await fixture({ '02-architect/README.md': README })
  try {
    const result = await repo.call('arch_write_lote', {
      itens: [
        { tipo: 'entities', modulo: 'contas', id: 'cliente', conteudo: '# `cliente`\n\n> quem compra\n\n**tabela.** contas.cliente\n\n## campos\n\n| campo | tipo | obrigatório | o que guarda | validação |\n|---|---|---|---|---|\n| `id-do-cliente` | `ClienteId` | sim | id | imutável |\n' },
        { tipo: 'entities', modulo: 'inexistente', id: 'x', conteudo: '# `x`\n' },
      ],
    })
    assert.equal(result.itens[0].acao, 'criado')
    assert.ok(result.itens[1].erro)
    assert.equal(await repo.exists('02-architect/contas/entities/cliente.md'), true)
  } finally {
    await repo.cleanup()
  }
})

test('arch_requirements lê bloco e mede cobertura', async () => {
  const repo = await fixture({
    ...baseFiles(),
    '01-gather/features/pedidos/pedidos.md': [
      '# pedidos',
      '',
      '## `comprar`',
      '',
      '**história.** cliente quer comprar.',
      '',
      '## `acompanhar`',
      '',
      '**história.** cliente quer saber onde está.',
      '',
    ].join('\n'),
  })
  try {
    const block = await repo.call('arch_requirements', { id: 'comprar' })
    assert.match(block.corpo, /cliente quer comprar/)

    const list = await repo.call('arch_requirements', { lista: true })
    assert.equal(list.total, 2)
    assert.equal(list.cobertas, 0)
  } finally {
    await repo.cleanup()
  }
})

test('cobertura conta feature citada por artefato', async () => {
  const repo = await fixture({
    ...baseFiles(),
    '01-gather/features/pedidos/pedidos.md': '# pedidos\n\n## `comprar`\n\n**história.** quer comprar.\n',
    '02-architect/pedidos/statements/abrir-pedido.md': [
      '# `abrir-pedido`',
      '',
      '> registra o pedido',
      '',
      '**papéis.** `cliente`',
      '**recebe.** `ref-para-cliente`',
      '**devolve.** `PedidoId`',
      '**escreve em.** `pedido`',
      '**features.** `comprar`',
      '',
      '## entradas',
      '',
      '| nome | tipo | obrigatório | o que é | validação |',
      '|---|---|---|---|---|',
      '| `ref-para-cliente` | `ClienteId` | sim | dono | precisa existir |',
      '',
      '## efeito',
      '',
      'Cria o pedido.',
      '',
    ].join('\n'),
  })
  try {
    const status = await repo.call('arch_status')
    assert.equal(status.requisitos.features, 1)
    assert.equal(status.requisitos.cobertas, 1)
    assert.equal(status.requisitos.descobertas, 0)
  } finally {
    await repo.cleanup()
  }
})

test('arch_review diagnostica, registra achados e resolve pendência', async () => {
  const repo = await fixture(baseFiles())
  try {
    const diagnostic = await repo.call('arch_review', { acao: 'diagnostico' })
    assert.equal(diagnostic.modulos, 3)
    assert.equal(diagnostic.erros, 0)

    const registered = await repo.call('arch_review', { acao: 'registrar', achados: 'módulo cobranca não tem tela\ndependência stripe sem quem usa', impacto: 'alto' })
    assert.equal(registered.registrados, 2)
    assert.equal(registered.revisar, 2)

    const again = await repo.call('arch_review', { acao: 'registrar', achados: 'módulo cobranca não tem tela' })
    assert.equal(again.registrados, 0)

    const resolved = await repo.call('arch_todo', { acao: 'resolver', texto: 'stripe sem quem usa' })
    assert.match(resolved.resolvido, /stripe/)

    const list = await repo.call('arch_todo')
    assert.deepEqual(list.revisar, ['módulo cobranca não tem tela'])
  } finally {
    await repo.cleanup()
  }
})

test('arch_review lê arquivo por faixa de linhas', async () => {
  const repo = await fixture(baseFiles())
  try {
    const result = await repo.call('arch_review', { acao: 'arquivo', arquivo: 'pedidos/statements/abrir-pedido.md', linha: 1, limite_linhas: 3 })
    assert.match(result.texto, /# `abrir-pedido`/)
    assert.equal(result.totalLinhas > 3, true)
  } finally {
    await repo.cleanup()
  }
})

test('arch_list, arch_find, arch_get e arch_references navegam o repositório', async () => {
  const repo = await fixture(baseFiles())
  try {
    const list = await repo.call('arch_list', { modulo: 'pedidos' })
    assert.equal(list.total, 7)

    const found = await repo.call('arch_find', { texto: 'pedido' })
    assert.ok(found.total > 0)

    const got = await repo.call('arch_get', { id: 'pedido', tipo: 'entities' })
    assert.equal(got.tipo, 'entities')
    assert.match(got.corpo, /pedidos\.pedido/)

    const refs = await repo.call('arch_references', { id: 'listar-pedidos' })
    assert.ok(refs.referencias.some((ref) => ref.id === 'tela-pedidos'))
  } finally {
    await repo.cleanup()
  }
})

test('arch_patch delete remove seção e arch_review lote devolve unidades com cursor', async () => {
  const repo = await fixture(baseFiles())
  try {
    await repo.call('arch_patch', { id: 'listar-pedidos', acao: 'delete', secao: 'filtros' })
    const text = await repo.read('02-architect/pedidos/queries/listar-pedidos.md')
    assert.equal(text.includes('## filtros'), false)

    const lote = await repo.call('arch_review', { acao: 'lote', limite: 2000 })
    assert.ok(lote.unidades.length > 0)
    assert.ok(lote.proximo > 0)
    assert.equal(lote.unidades[0].arquivo.endsWith('.md'), true)
  } finally {
    await repo.cleanup()
  }
})

test('arch_todo adiciona pendência com impacto e recusa duplicata', async () => {
  const repo = await fixture({
    ...baseFiles(),
    '02-architect/TODO.md': '# TODO\n\n> pendências\n\n## revisar\n\n## feito\n',
  })
  try {
    const first = await repo.call('arch_todo', { acao: 'adicionar', texto: 'definir módulo de pagamento', impacto: 'alto' })
    assert.equal(first.adicionado, 'definir módulo de pagamento')
    const again = await repo.call('arch_todo', { acao: 'adicionar', texto: 'definir módulo de pagamento' })
    assert.equal(again.jaExistia, true)
    const text = await repo.read('02-architect/TODO.md')
    assert.match(text, /- \[ \] \*\*alto\*\* — definir módulo de pagamento/)
  } finally {
    await repo.cleanup()
  }
})

test('arch_graph foca um módulo com dependentes e artefatos', async () => {
  const repo = await fixture(baseFiles())
  try {
    const graph = await repo.call('arch_graph', { modulo: 'catalogo' })
    assert.deepEqual(graph.usadoPor, ['pedidos'])
    assert.ok(graph.artefatos.some((art) => art.id === 'produto'))
  } finally {
    await repo.cleanup()
  }
})

test('arch_prompts lista e conclui prompts !! e @@ sem tocar em título', async () => {
  const repo = await fixture({
    ...baseFiles(),
    '02-architect/pedidos/ui/tela-pedidos.md': `${UI_ORIGINAL()}\n!! trocar a lista por mapa\n@@ conferir papel do operador\n## titulo continua título\n`,
  })
  try {
    const listed = await repo.call('arch_prompts')
    assert.equal(listed.total, 2)
    assert.equal(listed.itens[0].prompt, 'trocar a lista por mapa')

    const done = await repo.call('arch_prompts', { acao: 'concluir', arquivo: 'pedidos/ui/tela-pedidos.md', linha: listed.itens[0].linha })
    assert.equal(done.concluido, 'trocar a lista por mapa')

    const remaining = await repo.call('arch_prompts')
    assert.equal(remaining.total, 1)
    const text = await repo.read('02-architect/pedidos/ui/tela-pedidos.md')
    assert.match(text, /## titulo continua título/)
  } finally {
    await repo.cleanup()
  }
})

function UI_ORIGINAL() {
  return [
    '# `tela-pedidos`',
    '',
    '> acompanha o pedido do cliente',
    '',
    '**papéis.** `cliente`',
    '',
    '## ações',
    '',
    '| ação | tipo | alvo | papel |',
    '|---|---|---|---|',
    '| acompanhar | processo | `processar-pedido` | `cliente` |',
    '',
    '## mostra',
    '',
    '| bloco | de onde vem | como aparece |',
    '|---|---|---|',
    '| pedidos | `listar-pedidos` | lista com status |',
    '',
  ].join('\n')
}
