export interface ViewportSize {
  width: number
  height: number
}

export interface PrototypingConfig {
  project: string
  size: string
  sizes: Record<string, ViewportSize>
  prototype: string
  variant: string
  role: string | null
  scenario: string | null
  testCase: string | null
  approved: Record<string, boolean>
}

export interface BpmVariableDef {
  tipo: string
  inicial?: unknown
  disparaEvento?: string
}

export interface BpmStepDef {
  id: string
  titulo?: string
  statement?: string
  query?: string
  esperaEvento?: string
  evento?: string
  proximo?: string
  atualiza?: Record<string, unknown>
}

export interface BpmProcessDef {
  id: string
  titulo?: string
  origem02?: string
  origem01?: string[]
  gatilho?: string
  papeis?: string[]
  variaveis?: Record<string, BpmVariableDef>
  passos: BpmStepDef[]
}

export interface BpmInstance {
  instanceId: string
  processId: string
  status: 'em-andamento' | 'aguardando-evento' | 'concluido' | 'bloqueado'
  passoAtual: string | null
  aguardandoEvento: string | null
  progresso: number
  variaveis: Record<string, unknown>
  historico: { em: string; tipo: string; detalhe: string }[]
}

export interface BpmEventRecord {
  id: string
  em: string
  evento: string
  origem: string
  payload: Record<string, unknown>
}

export interface RoleDef {
  id: string
  nome?: string
  origem02?: string
  pode?: string[]
  negado?: string[]
}

export interface ScenarioDef {
  id: string
  titulo?: string
  persona?: string
  role?: string
  origem01?: string[]
  dados?: Record<string, unknown>
}

export interface ScreenProps {
  role: RoleDef | null
  scenario: ScenarioDef | null
  variant: string
  onNavigate?: (prototypeId: string) => void
}
