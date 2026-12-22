import { apply } from './engine.js'

export function createToolset({ cwd = process.cwd(), skillFile = new URL('../SKILL.md', import.meta.url) } = {}) {
  const tools = new Map()
  const skills = new Map()
  const ctx = {
    workingDirectory: { get: () => cwd },
    tools: { register: (tool) => tools.set(tool.name, tool) },
    skills: { register: (skill) => skills.set(skill.name, skill) },
    logger: { warn: () => {} },
  }
  apply(ctx, { skillFile })
  return {
    list: () => [...tools.values()].map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.parameters,
    })),
    has: (name) => tools.has(name),
    skill: (name = '03-prototype') => skills.get(name),
    async call(name, args = {}, { root } = {}) {
      const tool = tools.get(name)
      if (!tool) throw new Error(`ferramenta desconhecida: ${name}`)
      const payload = root && !args.raiz ? { ...args, raiz: root } : args
      return tool.execute(payload, {})
    },
  }
}
