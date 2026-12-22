import { apply } from './engine.js'

function toJsonSchema(parameters = {}) {
  const properties = {}
  const required = []
  for (const [key, def] of Object.entries(parameters)) {
    const { required: isRequired, ...rest } = def
    properties[key] = rest
    if (isRequired) required.push(key)
  }
  return {
    type: 'object',
    properties,
    ...(required.length ? { required } : {}),
    additionalProperties: false,
  }
}

export function createToolset(options = {}) {
  const cwd = options.cwd ?? process.cwd()
  const tools = new Map()
  let skill = null
  const ctx = {
    tools: { register: (def) => tools.set(def.name, def) },
    skills: { register: (def) => { skill = def } },
    workingDirectory: { get: () => cwd },
    logger: { warn: () => {} },
  }
  apply(ctx, { skillFile: '../SKILL.md' })

  return {
    skill,
    list() {
      return [...tools.values()].map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: toJsonSchema(tool.parameters),
      }))
    },
    has(name) { return tools.has(name) },
    async call(name, args = {}, exec = {}) {
      const def = tools.get(name)
      if (!def) throw new Error(`ferramenta não encontrada: ${name}`)
      return def.execute(args ?? {}, exec ?? {})
    },
  }
}
