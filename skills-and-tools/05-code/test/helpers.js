import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createToolset } from '../lib/toolset.js'

const INFRA_DOC = `# Infrastructure & Technical Stack — loja

- **NFRs determinantes**: latência < 300ms e custo controlado.
- **Opção escolhida**: Bun + Postgres + migrations exclusivas na fase 05-code.
`

const SUBPROJETOS = JSON.stringify({
  projeto: 'loja',
  subprojetos: [
    {
      id: 'core-api',
      caminho: '05-code/core-api',
      linguagem: 'TypeScript/Node',
      repositorio: 'https://github.com/org/loja-api.git',
      build: 'node -e "console.log(1)"',
      teste: 'node -e "process.exit(0)"',
      modulos: ['pedidos'],
    },
  ],
}, null, 2) + '\n'

const EXPERIMENTOS = '# Experimentos A/B — loja\n\n> plano A/B\n'

function sha(v) { return createHash('sha256').update(String(v)).digest('hex').slice(0, 16) }

export function baseProject(opts = {}) {
  const infraHash = sha(`${INFRA_DOC}\0${SUBPROJETOS}\0${EXPERIMENTOS}`)
  const escopoHash = sha(JSON.stringify({ nfrs: [], modulos: ['pedidos'], archTotal: 2, protoTotal: 1 }))
  const files = {
    '01-gather/02-features/01-pedidos/01-criar-pedido.md': '# `criar-pedido`\n\n> cliente cria pedido\n',
    '02-architect/README.md': '# arquitetura\n\n> módulos\n\n## módulos\n\n| módulo | o que é | depende de |\n|---|---|---|\n| `pedidos` | pedidos | — |\n',
    '02-architect/pedidos/statements/01-abrir-pedido.md': '# `abrir-pedido`\n\n> abre pedido\n\n**features.** `criar-pedido`\n',
    '02-architect/pedidos/queries/02-listar-pedidos.md': '# `listar-pedidos`\n\n> lista pedidos\n\n**features.** `criar-pedido`\n',
    '03-prototype/src/data/features/criar-pedido.feature': '@arch:abrir-pedido @gather:criar-pedido\nFeature: Criar pedido\n  Scenario: Ok\n    Given cliente\n    Then cria\n',
    '04-infrastructure/infrastructure.md': INFRA_DOC,
    '04-infrastructure/subprojetos.json': SUBPROJETOS,
    '04-infrastructure/experimentos.md': EXPERIMENTOS,
  }
  if (opts.approvedInfra !== false) {
    files['tmp/04-infrastructure/aprovacao.json'] = `${JSON.stringify({
      aprovada: true,
      aprovadaEm: '2026-12-22T00:00:00.000Z',
      infraHash,
      escopoHash,
    }, null, 2)}\n`
  }
  return files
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
    async read(rel) { return readFile(path.join(base, rel), 'utf8') },
    async write(rel, content) {
      const full = path.join(base, rel)
      await mkdir(path.dirname(full), { recursive: true })
      await writeFile(full, content, 'utf8')
    },
    async cleanup() { await rm(base, { recursive: true, force: true }) },
  }
}
