// Gerado por skills-and-tools/02-architect/scripts/build.mjs; não edite à mão.
import { apply as applyEngine, inject, name } from './lib/engine.js'

export { inject, name }

export function apply(ctx, config = {}) {
  return applyEngine(ctx, { ...config, skillFile: '../skills/02-architect/SKILL.md' })
}
