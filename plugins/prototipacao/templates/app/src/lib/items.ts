import type { Mode } from './types'

const raw = import.meta.glob('../data/**/*.{yml,yaml,ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const byPath = new Map<string, string>()
for (const [file, content] of Object.entries(raw)) {
  const clean = file.replace('../data/', '').replace(/^\.\//, '')
  byPath.set(clean, String(content))
}

export function contentFor(folder: string, id: string): string | undefined {
  for (const ext of ['yml', 'yaml', 'ts', 'tsx']) {
    const hit = byPath.get(`${folder}/${id}.${ext}`)
    if (hit) return hit
  }
  return undefined
}

export function listGenerated(folder: string): string[] {
  const ids = new Set<string>()
  for (const key of byPath.keys()) {
    const [dir, rest] = key.split('/')
    if (dir !== folder || !rest) continue
    ids.add(rest.replace(/\.(ya?ml|tsx?)$/, ''))
  }
  return [...ids].sort()
}

export function extensionFor(folder: string, id: string): string | undefined {
  for (const ext of ['yml', 'yaml', 'ts', 'tsx']) if (byPath.has(`${folder}/${id}.${ext}`)) return ext
}

export function modeFolder(mode: Mode): string {
  return mode === 'testes' ? 'tests' : mode === 'servicos' ? 'services' : mode === 'telas' ? 'screens' : mode === 'componentes' ? 'components' : mode === 'cenarios' ? 'scenarios' : 'roles'
}
