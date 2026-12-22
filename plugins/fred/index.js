// Gerado por skills-and-tools/fred/scripts/build.mjs; não edite à mão.
import * as gatherEngine from './lib/01-gather.js'
import * as archEngine from './lib/02-architect.js'
import * as protoEngine from './lib/03-prototype.js'
import * as codeEngine from './lib/04-code.js'
import { applyFred, inject, name } from './lib/pipeline.js'

export { inject, name }

export function apply(ctx, config = {}) {
  return applyFred(ctx, {
    config,
    engines: {
      '01-gather': gatherEngine,
      '02-architect': archEngine,
      '03-prototype': protoEngine,
      '04-code': codeEngine,
    },
    skillFiles: {
      '01-gather': new URL('./skills/01-gather/SKILL.md', import.meta.url),
      '02-architect': new URL('./skills/02-architect/SKILL.md', import.meta.url),
      '03-prototype': new URL('./skills/03-prototype/SKILL.md', import.meta.url),
      '04-code': new URL('./skills/04-code/SKILL.md', import.meta.url),
    },
  })
}
