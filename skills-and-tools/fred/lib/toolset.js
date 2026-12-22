import * as gatherEngine from '../../01-gather/lib/engine.js'
import * as archEngine from '../../02-architect/lib/engine.js'
import * as protoEngine from '../../03-prototype/lib/engine.js'
import * as infraEngine from '../../04-infrastructure/lib/engine.js'
import * as codeEngine from '../../05-code/lib/engine.js'
import { applyFred } from './pipeline.js'

export function createToolset({ cwd = process.cwd() } = {}) {
  const tools = new Map()
  const skills = new Map()
  const ctx = {
    workingDirectory: { get: () => cwd },
    tools: { register: (tool) => tools.set(tool.name, tool) },
    skills: { register: (skill) => skills.set(skill.name, skill) },
    logger: { warn: () => {} },
  }
  applyFred(ctx, {
    engines: {
      '01-gather': gatherEngine,
      '02-architect': archEngine,
      '03-prototype': protoEngine,
      '04-infrastructure': infraEngine,
      '05-code': codeEngine,
    },
    skillFiles: {
      '01-gather': new URL('../../01-gather/SKILL.md', import.meta.url),
      '02-architect': new URL('../../02-architect/SKILL.md', import.meta.url),
      '03-prototype': new URL('../../03-prototype/SKILL.md', import.meta.url),
      '04-infrastructure': new URL('../../04-infrastructure/SKILL.md', import.meta.url),
      '05-code': new URL('../../05-code/SKILL.md', import.meta.url),
    },
  })
  return {
    list: () => [...tools.values()].map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.parameters,
    })),
    has: (name) => tools.has(name),
    skills: () => [...skills.values()],
    skill: (name) => skills.get(name),
    async call(name, args = {}, { root } = {}) {
      const tool = tools.get(name)
      if (!tool) throw new Error(`ferramenta desconhecida: ${name}`)
      const payload = root && !args.raiz ? { ...args, raiz: root } : args
      return tool.execute(payload, {})
    },
  }
}
