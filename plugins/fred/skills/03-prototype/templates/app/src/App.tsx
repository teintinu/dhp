import { useEffect, useMemo, useState, type ComponentType } from 'react'
import { bpm } from './lib/bpm'
import type { BpmEventRecord, BpmInstance, BpmProcessDef, PrototypingConfig, RoleDef, ScenarioDef, ScreenProps } from './lib/types'
import { BpmInspector } from './views/BpmInspector'
import { HomeScreen } from './views/HomeScreen'
import { SpecPane } from './views/SpecPane'

const screenModules = import.meta.glob('./data/screens/*.tsx', { eager: true, import: 'default' }) as Record<string, ComponentType<ScreenProps>>
const reportModules = import.meta.glob('./data/reports/*.tsx', { eager: true, import: 'default' }) as Record<string, ComponentType<ScreenProps>>
const featureFiles = import.meta.glob('./data/features/*.feature', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>
const testFiles = import.meta.glob('./data/tests/*.test.ts', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>

function baseId(pathStr: string, ext: string) {
  return pathStr.split('/').pop()!.replace(new RegExp(`${ext.replace('.', '\\.')}$`), '')
}

export function App() {
  const [config, setConfig] = useState<PrototypingConfig | null>(null)
  const [roles, setRoles] = useState<string[]>([])
  const [scenarios, setScenarios] = useState<string[]>([])
  const [roleDef, setRoleDef] = useState<RoleDef | null>(null)
  const [scenarioDef, setScenarioDef] = useState<ScenarioDef | null>(null)
  const [bpmOpen, setBpmOpen] = useState(false)
  const [instances, setInstances] = useState<BpmInstance[]>(() => bpm.listInstances())
  const [events, setEvents] = useState<BpmEventRecord[]>(() => bpm.listEvents())

  const prototypes = useMemo(() => {
    const map = new Map<string, { id: string; kind: 'screen' | 'report'; variants: string[] }>()
    map.set('inicial', { id: 'inicial', kind: 'screen', variants: ['padrao'] })
    const register = (mods: Record<string, unknown>, kind: 'screen' | 'report') => {
      for (const file of Object.keys(mods)) {
        const raw = baseId(file, '.tsx')
        const [id, variant = 'padrao'] = raw.split('--')
        const existing = map.get(id) ?? { id, kind, variants: [] }
        if (!existing.variants.includes(variant)) existing.variants.push(variant)
        map.set(id, existing)
      }
    }
    register(screenModules, 'screen')
    register(reportModules, 'report')
    return [...map.values()]
  }, [])

  const testCases = useMemo(() => {
    const out: { id: string; label: string; content: string }[] = []
    for (const [file, content] of Object.entries(featureFiles)) {
      const id = baseId(file, '.feature')
      out.push({ id: `gherkin:${id}`, label: `Gherkin · ${id}`, content })
    }
    for (const [file, content] of Object.entries(testFiles)) {
      const id = baseId(file, '.test.ts')
      out.push({ id: `test:${id}`, label: `BunTest · ${id}`, content })
    }
    return out.sort((a, b) => a.id.localeCompare(b.id))
  }, [])

  useEffect(() => {
    bpm.attachSql({
      runStatement: (id, params) => {
        fetch(`/api/statements/${encodeURIComponent(id)}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(params),
        }).catch(() => {})
      },
      runQuery: (id, params) => {
        fetch(`/api/queries/${encodeURIComponent(id)}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(params),
        }).catch(() => {})
      },
    })
    fetch('/api/config').then((r) => r.json()).then(setConfig).catch(() => {})
    fetch('/api/roles').then((r) => r.json()).then(setRoles).catch(() => {})
    fetch('/api/scenarios').then((r) => r.json()).then(setScenarios).catch(() => {})
    fetch('/api/processes').then((r) => r.json()).then((defs: BpmProcessDef[]) => {
      for (const d of defs) bpm.registerProcess(d)
    }).catch(() => {})
    return bpm.subscribe(() => {
      setInstances(bpm.listInstances())
      setEvents(bpm.listEvents())
    })
  }, [])

  useEffect(() => {
    if (!config?.role) { setRoleDef(null); return }
    fetch(`/api/roles/${encodeURIComponent(config.role)}`).then((r) => r.ok ? r.json() : null).then(setRoleDef).catch(() => setRoleDef(null))
  }, [config?.role])

  useEffect(() => {
    if (!config?.scenario) { setScenarioDef(null); return }
    fetch(`/api/scenarios/${encodeURIComponent(config.scenario)}`).then((r) => r.ok ? r.json() : null).then(setScenarioDef).catch(() => setScenarioDef(null))
    fetch(`/api/scenarios/${encodeURIComponent(config.scenario)}/load`, { method: 'POST' }).catch(() => {})
  }, [config?.scenario])

  async function updateConfig(patch: Partial<PrototypingConfig>) {
    setConfig((prev) => prev ? { ...prev, ...patch } : prev)
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(patch),
    })
    if (res.ok) setConfig(await res.json())
  }

  async function toggleApprove() {
    if (!config) return
    const key = config.variant && config.variant !== 'padrao' ? `${config.prototype}--${config.variant}` : config.prototype
    const approved = !config.approved?.[key]
    const res = await fetch('/api/approve', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: key, approved }),
    })
    if (res.ok) setConfig(await res.json())
  }

  const activeProto = prototypes.find((p) => p.id === (config?.prototype ?? 'inicial')) ?? prototypes[0]
  const activeVariant = config?.variant && activeProto.variants.includes(config.variant) ? config.variant : activeProto.variants[0]
  const approvalKey = activeVariant !== 'padrao' ? `${activeProto.id}--${activeVariant}` : activeProto.id
  const isApproved = Boolean(config?.approved?.[approvalKey])
  const viewport = config?.sizes?.[config.size] ?? { width: 1280, height: 820 }
  const activeTestCase = testCases.find((t) => t.id === config?.testCase) ?? null

  const RenderedComponent = useMemo(() => {
    const fileKey = activeVariant === 'padrao' ? `${activeProto.id}.tsx` : `${activeProto.id}--${activeVariant}.tsx`
    if (activeProto.kind === 'report') return reportModules[`./data/reports/${fileKey}`] ?? null
    return screenModules[`./data/screens/${fileKey}`] ?? null
  }, [activeProto, activeVariant])

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">{config?.project ?? '__PROJECT__'} <span>03-prototype</span></div>

        <label>
          Protótipo
          <select
            value={activeProto.id}
            onChange={(e) => updateConfig({ prototype: e.target.value, variant: 'padrao', testCase: null })}
          >
            {prototypes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.kind === 'report' ? '📊 ' : ''}{p.id}
              </option>
            ))}
          </select>
        </label>

        {activeProto.variants.length > 1 && (
          <label>
            Variante
            <select value={activeVariant} onChange={(e) => updateConfig({ variant: e.target.value })}>
              {activeProto.variants.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
        )}

        <label>
          Persona/Role
          <select value={config?.role ?? ''} onChange={(e) => updateConfig({ role: e.target.value || null })}>
            <option value="">livre</option>
            {roles.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>

        <label>
          Cenário
          <select value={config?.scenario ?? ''} onChange={(e) => updateConfig({ scenario: e.target.value || null })}>
            <option value="">padrão</option>
            {scenarios.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>

        <label>
          TestCase
          <select value={config?.testCase ?? ''} onChange={(e) => updateConfig({ testCase: e.target.value || null })}>
            <option value="">— protótipo —</option>
            {testCases.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>

        <label>
          Tela
          <select value={config?.size ?? 'desktop'} onChange={(e) => updateConfig({ size: e.target.value })}>
            {Object.entries(config?.sizes ?? { mobile: { width: 390, height: 844 }, desktop: { width: 1280, height: 820 } }).map(([k, v]) => (
              <option key={k} value={k}>{k} ({v.width}×{v.height})</option>
            ))}
          </select>
        </label>

        <div className="spacer" />

        <button type="button" className={bpmOpen ? 'active' : ''} onClick={() => setBpmOpen((o) => !o)}>
          BPM ({instances.length})
        </button>
        <button type="button" className={isApproved ? 'approved' : ''} onClick={toggleApprove}>
          {isApproved ? '✓ Aprovado' : 'Aprovar'}
        </button>
      </header>

      <div className="workspace">
        <div className="stage">
          <div className="viewport" style={{ width: viewport.width, minHeight: viewport.height }}>
            {activeTestCase ? (
              <SpecPane title={activeTestCase.label} content={activeTestCase.content} />
            ) : RenderedComponent ? (
              <RenderedComponent
                role={roleDef}
                scenario={scenarioDef}
                variant={activeVariant}
                onNavigate={(id) => updateConfig({ prototype: id, variant: 'padrao' })}
              />
            ) : (
              <HomeScreen
                role={roleDef}
                scenario={scenarioDef}
                variant={activeVariant}
                onNavigate={(id) => updateConfig({ prototype: id, variant: 'padrao' })}
              />
            )}
          </div>
        </div>

        {bpmOpen && <BpmInspector instances={instances} events={events} onClose={() => setBpmOpen(false)} />}
      </div>
    </div>
  )
}
