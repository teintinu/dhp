import { useEffect, useMemo, useState, type ComponentType } from 'react'
import requirements from './data/requirements.json'
import { contentFor, listGenerated, modeFolder } from './lib/items'
import { statusOf, statusLabel, type ItemStatus } from './lib/status'
import { MODES, type Mode, type PrototypingConfig, type Requirements } from './lib/types'
import { CodePane } from './views/CodePane'
import { ProductScreen } from './views/ProductScreen'
import { RolePane } from './views/RolePane'

const REQ = requirements as Requirements

function merge(items: { id: string; title?: string }[], folder: string) {
  const generated = listGenerated(folder).map(id => ({ id }))
  return [...items, ...generated.filter(g => !items.some(i => i.id === g.id))]
}

function itemsFor(mode: Mode): { id: string; title?: string }[] {
  if (mode === 'roles') return merge([], 'roles')
  if (mode === 'cenarios') return merge(REQ.cenarios, 'scenarios')
  if (mode === 'testes') return merge(REQ.casos, 'tests')
  if (mode === 'servicos') return merge(REQ.servicos, 'services')
  if (mode === 'telas') return merge(REQ.telas, 'screens')
  return merge(REQ.componentes, 'components')
}

export function App() {
  const params = new URLSearchParams(window.location.search)
  const render = params.get('render') === '1'
  return render ? <RenderView /> : <Shell />
}

const screens = import.meta.glob('./data/screens/*.tsx', { eager: true, import: 'default' }) as Record<string, ComponentType<{ data?: unknown; features?: string[] }>>
const components = import.meta.glob('./data/components/*.tsx', { eager: true, import: 'default' }) as Record<string, ComponentType>

function RenderView() {
  const params = new URLSearchParams(window.location.search)
  const mode = (params.get('mode') ?? 'telas') as Mode
  const id = params.get('id') ?? 'principal'
  const scenario = params.get('scenario')
  const role = params.get('role')
  const [data, setData] = useState<{ features?: string[]; data?: unknown } | null>(null)

  useEffect(() => {
    if (mode !== 'telas' || !scenario) return
    fetch(`/api/scenarios/${encodeURIComponent(scenario)}`).then(r => r.json()).then(setData).catch(() => setData(null))
  }, [mode, scenario])

  if (mode === 'telas') {
    if (id === 'principal') return <ProductScreen scenario={scenario} role={role} />
    const screen = screens[`./data/screens/${id}.tsx`]
    if (screen) {
      const Screen = screen
      return <div className="preview-pane"><Screen data={data?.data} features={data?.features} /></div>
    }
    const source = contentFor('screens', id)
    return source ? <div className="screen-source"><CodePane content={source} language="tela" /></div> : <div className="empty">Tela sem protótipo.</div>
  }

  if (mode === 'componentes') {
    const component = components[`./data/components/${id}.tsx`]
    const source = contentFor(modeFolder(mode), id)
    if (component) {
      const Component = component
      return (
        <div className="component-pane">
          <div className="preview-pane"><Component /></div>
          <div className="source-pane"><CodePane content={source} language="componente" /></div>
        </div>
      )
    }
  }

  const content = contentFor(modeFolder(mode), id)
  if (mode === 'roles') return <RolePane content={content} />
  return <div className="render-pane"><CodePane content={content} language={mode} /></div>
}

function Shell() {
  const [mode, setMode] = useState<Mode>('telas')
  const [selected, setSelected] = useState<Record<string, string>>({ telas: 'principal' })
  const [config, setConfig] = useState<PrototypingConfig | null>(null)
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<'todos' | ItemStatus>('todos')
  const [scenario, setScenario] = useState<string | null>(null)
  const [testCase, setTestCase] = useState<string | null>(null)
  const [scenarios, setScenarios] = useState<string[]>([])
  const [roles, setRoles] = useState<string[]>([])
  const [role, setRole] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/config').then(r => r.json()).then((c: PrototypingConfig) => {
      setConfig(c)
      setScenario(c.scenario)
      setTestCase(c.testCase)
    })
    fetch('/api/scenarios').then(r => r.json()).then(setScenarios)
    fetch('/api/roles').then(r => r.json()).then(setRoles)
  }, [])

  const items = useMemo(() => itemsFor(mode), [mode])
  const current = selected[mode] ?? items[0]?.id ?? ''
  const folder = modeFolder(mode)

  const rows = useMemo(() => items.map(item => {
    const content = contentFor(folder, item.id)
    const approved = Boolean(config?.approved?.[item.id])
    return { ...item, content, status: statusOf(Boolean(content), approved) }
  }), [items, folder, config])

  const visible = rows.filter(r => {
    if (filtro !== 'todos' && r.status !== filtro) return false
    if (!busca) return true
    const q = busca.toLowerCase()
    return r.id.toLowerCase().includes(q) || (r.title ?? '').toLowerCase().includes(q)
  })

  const size = config?.sizes?.[config.size] ?? { width: 390, height: 844 }
  const renderUrl = `/?render=1&mode=${mode}&id=${encodeURIComponent(current)}&scenario=${encodeURIComponent(scenario ?? '')}&case=${encodeURIComponent(testCase ?? '')}&role=${encodeURIComponent(role ?? '')}`

  async function approve() {
    if (!current) return
    const approved = !config?.approved?.[current]
    const res = await fetch('/api/approve', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: current, approved }),
    })
    if (res.ok) {
      const next = await fetch('/api/config').then(r => r.json()) as PrototypingConfig
      setConfig(next)
    }
  }

  return (
    <div className="shell">
      <header className="toolbar">
        <div className="brand">Pequab <span>prototyping</span></div>
        <nav className="modes">
          {MODES.map(m => (
            <button key={m.id} type="button" className={m.id === mode ? 'on' : ''} onClick={() => setMode(m.id)}>
              {m.label}
            </button>
          ))}
        </nav>
        <div className="controls">
          {mode === 'telas' && (
            <>
              <label>
                Tamanho
                <select value={config?.size ?? 'mobile'} onChange={async e => {
                  const value = e.target.value
                  if (!config) return
                  setConfig({ ...config, size: value })
                  await fetch('/api/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ size: value }) })
                }}>
                  {Object.keys(config?.sizes ?? { mobile: {}, desktop: {} }).map(s => <option key={s} value={s}>{s} ({config?.sizes[s]?.width}×{config?.sizes[s]?.height})</option>)}
                </select>
              </label>
              <label>
                Cenário
                <select value={scenario ?? ''} onChange={e => setScenario(e.target.value)}>
                  <option value="">—</option>
                  {scenarios.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label>
                Role
                <select value={role ?? ''} onChange={e => setRole(e.target.value)}>
                  <option value="">—</option>
                  {roles.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </label>
              <label>
                Caso
                <select value={testCase ?? ''} onChange={e => setTestCase(e.target.value)}>
                  <option value="">—</option>
                  {REQ.casos.map(c => <option key={c.id} value={c.id}>{c.id}</option>)}
                </select>
              </label>
            </>
          )}
          <button type="button" className={config?.approved?.[current] ? 'approved' : 'ghost'} onClick={approve} disabled={!current}>
            {config?.approved?.[current] ? 'Aprovado' : 'Aprovar'}
          </button>
        </div>
      </header>

      <div className="body">
        <aside className="sidebar">
          <input className="filter" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Filtrar identificador…" />
          <select className="filter" value={filtro} onChange={e => setFiltro(e.target.value as typeof filtro)}>
            <option value="todos">Todos</option>
            <option value="por-fazer">Por fazer</option>
            <option value="prototipado">Prototipado</option>
            <option value="aprovado">Aprovado</option>
          </select>
          <ul>
            {visible.map(r => (
              <li key={r.id}>
                <button type="button" className={r.id === current ? 'on' : ''} onClick={() => setSelected(s => ({ ...s, [mode]: r.id }))}>
                  <span className={`dot ${r.status}`} title={statusLabel(r.status)} />
                  <span className="id">{r.id}</span>
                  {r.title && <span className="title">{r.title}</span>}
                </button>
              </li>
            ))}
            {!visible.length && <li className="empty">Nada aqui.</li>}
          </ul>
          <footer>{rows.filter(r => r.status === 'aprovado').length} aprovados · {rows.filter(r => r.status === 'prototipado').length} prototipados · {rows.filter(r => r.status === 'por-fazer').length} por fazer</footer>
        </aside>

        <main className="stage" style={{ padding: mode === 'telas' ? 24 : 0 }}>
          <iframe
            key={`${mode}-${current}-${scenario}-${testCase}-${role}-${config?.size}`}
            title="protótipo"
            src={renderUrl}
            style={mode === 'telas' ? { width: size.width, height: size.height } : { width: '100%', height: '100%' }}
          />
        </main>
      </div>
    </div>
  )
}
