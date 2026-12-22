import type { BpmEventRecord, BpmInstance, BpmProcessDef, RoleDef } from './types'

export type RuleValidator = (ctx: { processId?: string; statement?: string; role?: RoleDef | null; payload: Record<string, unknown> }) => string | null

export interface BpmSqlExecutor {
  runStatement?: (statementId: string, params: Record<string, unknown>) => unknown
  runQuery?: (queryId: string, params: Record<string, unknown>) => unknown
}

export class BpmSimulator {
  private defs = new Map<string, BpmProcessDef>()
  private instances = new Map<string, BpmInstance>()
  private events: BpmEventRecord[] = []
  private rules = new Map<string, RuleValidator>()
  private listeners = new Set<() => void>()
  private sql: BpmSqlExecutor = {}
  private seq = 1

  attachSql(executor: BpmSqlExecutor) {
    this.sql = executor
  }

  registerProcess(def: BpmProcessDef) {
    this.defs.set(def.id, def)
    this.notify()
  }

  registerRule(ruleId: string, validator: RuleValidator) {
    this.rules.set(ruleId, validator)
  }

  listDefinitions(): BpmProcessDef[] {
    return [...this.defs.values()]
  }

  listInstances(): BpmInstance[] {
    return [...this.instances.values()].reverse()
  }

  listEvents(): BpmEventRecord[] {
    return [...this.events].reverse()
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private notify() {
    for (const fn of this.listeners) fn()
  }

  checkPermission(role: RoleDef | null | undefined, actionId: string): boolean {
    if (!role) return true
    if (role.negado?.includes(actionId)) return false
    if (role.pode && role.pode.length > 0) return role.pode.includes(actionId) || role.pode.includes('*')
    return true
  }

  assertRules(ctx: { processId?: string; statement?: string; role?: RoleDef | null; payload: Record<string, unknown> }) {
    for (const [ruleId, fn] of this.rules) {
      const violation = fn(ctx)
      if (violation) throw new Error(`Regra ${ruleId} violada: ${violation}`)
    }
  }

  startProcess(processId: string, input: Record<string, unknown> = {}, role?: RoleDef | null): BpmInstance {
    const def = this.defs.get(processId)
    if (!def) throw new Error(`Processo BPM não registrado: ${processId}`)
    if (def.papeis?.length && role && !def.papeis.includes(role.id)) {
      throw new Error(`Papel "${role.id}" não tem permissão para iniciar "${processId}"`)
    }
    if (!this.checkPermission(role, processId)) {
      throw new Error(`Permissão negada ao papel "${role?.id}" para "${processId}"`)
    }
    this.assertRules({ processId, role, payload: input })

    const variaveis: Record<string, unknown> = {}
    for (const [key, spec] of Object.entries(def.variaveis ?? {})) {
      variaveis[key] = input[key] !== undefined ? input[key] : spec.inicial ?? null
    }
    for (const [key, val] of Object.entries(input)) {
      if (!(key in variaveis)) variaveis[key] = val
    }

    const first = def.passos[0] ?? null
    const instanceId = `${processId}#${this.seq++}`
    const inst: BpmInstance = {
      instanceId,
      processId,
      status: first ? (first.esperaEvento ? 'aguardando-evento' : 'em-andamento') : 'concluido',
      passoAtual: first ? first.id : null,
      aguardandoEvento: first?.esperaEvento ?? null,
      progresso: first ? Math.round((1 / Math.max(def.passos.length, 1)) * 100) : 100,
      variaveis,
      historico: [{ em: new Date().toISOString(), tipo: 'inicio', detalhe: `Iniciado por ${role?.id ?? 'simulador'}` }],
    }
    this.instances.set(instanceId, inst)
    if (first && !first.esperaEvento) this.applyStep(def, inst, first)
    this.notify()
    return inst
  }

  advance(instanceId: string, patch: Record<string, unknown> = {}, role?: RoleDef | null): BpmInstance {
    const inst = this.instances.get(instanceId)
    if (!inst) throw new Error(`Instância BPM não encontrada: ${instanceId}`)
    const def = this.defs.get(inst.processId)
    if (!def) throw new Error(`Definição não encontrada: ${inst.processId}`)
    if (inst.status === 'concluido') return inst

    const idx = def.passos.findIndex((s) => s.id === inst.passoAtual)
    const current = idx >= 0 ? def.passos[idx] : null
    if (current?.statement && !this.checkPermission(role, current.statement)) {
      throw new Error(`Permissão negada ao papel "${role?.id}" para statement "${current.statement}"`)
    }
    this.assertRules({ processId: def.id, statement: current?.statement, role, payload: { ...inst.variaveis, ...patch } })

    this.updateVariables(def, inst, patch)
    const nextStep = current?.proximo
      ? def.passos.find((s) => s.id === current.proximo) ?? null
      : idx >= 0 ? def.passos[idx + 1] ?? null : null

    if (!nextStep) {
      inst.passoAtual = null
      inst.aguardandoEvento = null
      inst.status = 'concluido'
      inst.progresso = 100
      inst.historico.push({ em: new Date().toISOString(), tipo: 'fim', detalhe: 'Processo concluído' })
      this.notify()
      return inst
    }

    inst.passoAtual = nextStep.id
    const nextIdx = def.passos.findIndex((s) => s.id === nextStep.id)
    inst.progresso = Math.round(((nextIdx + 1) / def.passos.length) * 100)
    if (nextStep.esperaEvento) {
      inst.status = 'aguardando-evento'
      inst.aguardandoEvento = nextStep.esperaEvento
      inst.historico.push({ em: new Date().toISOString(), tipo: 'espera', detalhe: `Aguardando evento "${nextStep.esperaEvento}"` })
    } else {
      inst.status = 'em-andamento'
      inst.aguardandoEvento = null
      this.applyStep(def, inst, nextStep)
    }
    this.notify()
    return inst
  }

  emitEvent(evento: string, payload: Record<string, unknown> = {}, origem = 'simulador') {
    const rec: BpmEventRecord = {
      id: `evt-${this.seq++}`,
      em: new Date().toISOString(),
      evento,
      origem,
      payload,
    }
    this.events.push(rec)
    for (const inst of this.instances.values()) {
      if (inst.status === 'aguardando-evento' && inst.aguardandoEvento === evento) {
        inst.historico.push({ em: rec.em, tipo: 'evento-recebido', detalhe: `Recebeu "${evento}"` })
        this.advance(inst.instanceId, payload)
      }
    }
    this.notify()
    return rec
  }

  private applyStep(def: BpmProcessDef, inst: BpmInstance, step: BpmProcessDef['passos'][number]) {
    if (step.statement && this.sql.runStatement) {
      this.sql.runStatement(step.statement, inst.variaveis)
    }
    if (step.query && this.sql.runQuery) {
      const rows = this.sql.runQuery(step.query, inst.variaveis)
      if (rows !== undefined) inst.variaveis[`resultado_${step.query}`] = rows
    }
    if (step.atualiza) this.updateVariables(def, inst, step.atualiza)
    inst.historico.push({
      em: new Date().toISOString(),
      tipo: 'passo',
      detalhe: step.titulo || step.statement || step.query || step.id,
    })
    if (step.evento) {
      this.events.push({
        id: `evt-${this.seq++}`,
        em: new Date().toISOString(),
        evento: step.evento,
        origem: inst.instanceId,
        payload: { ...inst.variaveis },
      })
    }
    const isLast = !step.proximo && def.passos[def.passos.length - 1]?.id === step.id
    if (isLast) {
      inst.status = 'concluido'
      inst.progresso = 100
    }
  }

  private updateVariables(def: BpmProcessDef, inst: BpmInstance, patch: Record<string, unknown>) {
    for (const [k, v] of Object.entries(patch)) {
      inst.variaveis[k] = v
      const varDef = def.variaveis?.[k]
      if (varDef?.disparaEvento) {
        this.events.push({
          id: `evt-${this.seq++}`,
          em: new Date().toISOString(),
          evento: varDef.disparaEvento,
          origem: `${inst.instanceId}:${k}`,
          payload: { [k]: v },
        })
      }
    }
  }

  reset() {
    this.instances.clear()
    this.events = []
    this.notify()
  }
}

export const bpm = new BpmSimulator()
export function createBpmSimulator() {
  return new BpmSimulator()
}
