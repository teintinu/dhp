// Gerado por skills-and-tools/01-gather/scripts/build.mjs; não edite à mão.
import { apply as applyEngine, inject, name } from './lib/engine.js'

export { inject, name }

export function apply(ctx, config = {}) {
  return applyEngine(ctx, { ...config, skillFile: '../skills/01-gather/SKILL.md' })
}
