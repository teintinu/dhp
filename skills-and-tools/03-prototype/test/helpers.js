import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createToolset } from '../lib/toolset.js'

export function baseProject() {
  return {
    '01-gather/02-features/01-pedidos/01-criar-pedido.md': '# `criar-pedido`\n\n> cliente cria pedido\n\n**história.** criar pedido\n',
    '01-gather/04-rules/01-sem-valor-negativo.md': '# `sem-valor-negativo`\n\n> proíbe valor negativo\n\n**enunciado.** nenhum pedido pode ter valor negativo.\n',
    '02-architect/README.md': [
      '# arquitetura', '', '> módulos', '',
      '## módulos', '', '| módulo | o que é | depende de |', '|---|---|---|', '| `pedidos` | pedidos | — |', '',
      '## dependências externas', '', '| dependência | tipo | o que fornece | usada por |', '|---|---|---|---|',
    ].join('\n'),
    '02-architect/pedidos/roles/cliente.md': '# `cliente`\n\n> papel cliente\n\n**features.** `criar-pedido`\n',
    '02-architect/pedidos/entities/pedido.md': [
      '# `pedido`', '', '> entidade pedido', '', '**tabela.** pedidos.pedido', '**features.** `criar-pedido`', '',
      '## campos', '', '| campo | tipo | obrigatório | o que é | validação |', '|---|---|---|---|---|',
      '| `id-do-pedido` | `PedidoId` | sim | id | imutável |',
      '| `valor-do-pedido` | `moeda` | sim | valor | maior que zero |', '',
    ].join('\n'),
    '02-architect/pedidos/statements/abrir-pedido.md': '# `abrir-pedido`\n\n> abre pedido\n\n**papéis.** `cliente`\n**escreve em.** `pedido`\n**features.** `criar-pedido`\n',
    '02-architect/pedidos/processes/processar-pedido.md': '# `processar-pedido`\n\n> processo de pedido\n\n**inicia com.** `abrir-pedido`\n**papéis.** `cliente`\n**features.** `criar-pedido`\n',
    '02-architect/pedidos/ui/tela-pedidos.md': '# `tela-pedidos`\n\n> tela de pedidos\n\n**papéis.** `cliente`\n**features.** `criar-pedido`\n',
  }
}

export async function fixture(files = {}) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'dhp-proto-'))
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
