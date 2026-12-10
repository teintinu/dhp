import { apply } from './engine.js'

/**
 * Registra as ferramentas req_* sem depender do Host do DSH.
 * Devolve o catálogo tipado e um chamador que sempre fixa a raiz do levantamento.
 */
export function createToolset({ cwd = process.cwd(), review = true } = {}) {
  const tools = new Map()
  const ctx = {
    tools: { register: (definition) => { tools.set(definition.name, definition) } },
    skills: { register: () => {} },
    workingDirectory: { get: () => cwd },
    logger: { warn: () => {} },
  }
  apply(ctx, { identifiers: review, skillFile: '../SKILL.md' })

  return {
    cwd,
    list() {
      return [...tools.values()].map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.parameters,
      }))
    },
    has(name) { return tools.has(name) },
    async call(name, args = {}, { root = cwd } = {}) {
      const tool = tools.get(name)
      if (!tool) throw new Error(`ferramenta não encontrada: ${name}`)
      return tool.execute({ raiz: root, ...args }, {})
    },
  }
}
