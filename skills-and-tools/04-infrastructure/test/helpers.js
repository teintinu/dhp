import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createToolset } from '../lib/toolset.js'

export async function fixture(files = {}) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'dhp-infra-'))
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
      const out = await toolset.call(name, { raiz: base, ...args }, { root: base })
      return JSON.parse(out)
    },
    read(rel) { return readFile(path.join(base, rel), 'utf8') },
    async write(rel, content) {
      const full = path.join(base, rel)
      await mkdir(path.dirname(full), { recursive: true })
      await writeFile(full, content, 'utf8')
    },
    cleanup() { return rm(base, { recursive: true, force: true }) },
  }
}

export function baseProject() {
  return {
    '01-gather/02-features/01-pedidos/01-criar-pedido.md': '# `criar-pedido`\n\n> criar pedido\n\n**história.** cliente cria pedido.\n',
    '01-gather/04-rules/01-latencia-p95.md': '# `latencia-p95`\n\n> latência p95 abaixo de 200ms\n',
    '02-architect/README.md': '# arquitetura\n\n> módulos\n\n## módulos\n\n| módulo | o que é | depende de |\n|---|---|---|\n| `pedidos` | pedidos | — |\n',
    '02-architect/pedidos/processes/processar-pedido.md': '# `processar-pedido`\n\n> processo de pedido\n',
    '03-prototype/src/data/screens/pedidos-home.yml': 'id: pedidos-home\n',
  }
}
