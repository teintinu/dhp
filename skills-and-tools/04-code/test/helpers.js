import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createToolset } from '../lib/toolset.js'

export function baseProject() {
  return {
    '01-gather/02-features/01-pedidos/01-criar-pedido.md': '# `criar-pedido`\n\n> cliente cria pedido\n',
    '02-architect/README.md': '# arquitetura\n\n> módulos\n\n## módulos\n\n| módulo | o que é | depende de |\n|---|---|---|\n| `pedidos` | pedidos | — |\n',
    '02-architect/pedidos/statements/abrir-pedido.md': '# `abrir-pedido`\n\n> abre pedido\n\n**features.** `criar-pedido`\n',
    '02-architect/pedidos/queries/listar-pedidos.md': '# `listar-pedidos`\n\n> lista pedidos\n\n**features.** `criar-pedido`\n',
    '03-prototype/src/data/features/criar-pedido.feature': '@arch:abrir-pedido @gather:criar-pedido\nFeature: Criar pedido\n  Scenario: Ok\n    Given cliente\n    Then cria\n',
  }
}

export async function fixture(files = {}) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'dhp-code-'))
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(base, rel)
    await mkdir(path.dirname(full), { recursive: true })
    await writeFile(full, content, 'utf8')
  }
  const toolset = createToolset({ cwd: base })
  return {
    base,
    toolset,
    async call(name, args = {}) {
      return JSON.parse(await toolset.call(name, args, { root: base }))
    },
    async read(rel) {
      return readFile(path.join(base, rel), 'utf8')
    },
    async write(rel, content) {
      const full = path.join(base, rel)
      await mkdir(path.dirname(full), { recursive: true })
      await writeFile(full, content, 'utf8')
    },
    async cleanup() {
      await rm(base, { recursive: true, force: true })
    },
  }
}
