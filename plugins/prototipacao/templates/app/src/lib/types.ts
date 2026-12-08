export type Mode = 'roles' | 'cenarios' | 'testes' | 'servicos' | 'telas' | 'componentes'

export interface Requirement {
  id: string
  title?: string
}

export interface Requirements {
  features: Requirement[]
  cenarios: Requirement[]
  casos: Requirement[]
  servicos: Requirement[]
  telas: Requirement[]
  componentes: Requirement[]
}

export interface PrototypingConfig {
  sizes: Record<string, { width: number; height: number }>
  size: string
  scenario: string | null
  testCase: string | null
  approved: Record<string, boolean>
}

export const MODES: { id: Mode; label: string; folder: string; ext: string }[] = [
  { id: 'roles', label: 'Roles', folder: 'roles', ext: 'yml' },
  { id: 'cenarios', label: 'Cenários', folder: 'cenarios', ext: 'yml' },
  { id: 'testes', label: 'Testes', folder: 'tests', ext: 'ts' },
  { id: 'servicos', label: 'Serviços', folder: 'services', ext: 'ts' },
  { id: 'telas', label: 'Telas', folder: 'screens', ext: 'tsx' },
  { id: 'componentes', label: 'Componentes', folder: 'components', ext: 'tsx' },
]
