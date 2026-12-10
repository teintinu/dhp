import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

/** Monta um 01-gather temporário e devolve as ferramentas registradas pelo plugin. */
export async function fixture(files, options = {}) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'dhp-gather-'))
  const root = path.join(base, '01-gather')
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel)
    await mkdir(path.dirname(full), { recursive: true })
    await writeFile(full, content, 'utf8')
  }
  const tools = new Map()
  const ctx = {
    tools: { register: (def) => tools.set(def.name, def) },
    skills: { register: () => {} },
    workingDirectory: { get: () => base },
    logger: { warn: () => {} },
  }
  apply(ctx, options.config ?? {})
  return {
    base,
    root,
    tools,
    async call(name, args = {}) {
      const def = tools.get(name)
      if (!def) throw new Error(`ferramenta não registrada: ${name}`)
      const output = await def.execute({ raiz: base, ...args }, {})
      return JSON.parse(output)
    },
    pathOf(rel) {
      return String(rel).startsWith('tmp/01-gather/') ? path.join(base, rel) : path.join(root, rel)
    },
    read(rel) {
      return readFile(this.pathOf(rel), 'utf8')
    },
    write(rel, content) {
      return writeFile(this.pathOf(rel), content, 'utf8')
    },
    exists(rel) {
      return readFile(this.pathOf(rel), 'utf8').then(() => true, () => false)
    },
    cleanup() {
      return rm(base, { recursive: true, force: true })
    },
  }
}

export function cardFamilia(id, extra = '') {
  return [
    '# família',
    '',
    `## \`${id}\``,
    '',
    '**história.** pessoa quer algo.',
    '**entra.** dado.',
    '**sai.** resultado.',
    '**bordas.** sem dado.',
    '',
    extra,
  ].join('\n')
}
