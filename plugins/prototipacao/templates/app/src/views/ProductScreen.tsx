import { useEffect, useState } from 'react'

interface Scenario {
  id: string
  features?: string[]
  data?: Record<string, unknown>
}

export function ProductScreen({ scenario, role }: { scenario: string | null; role?: string | null }) {
  const [data, setData] = useState<Scenario | null>(null)
  const [roleFeatures, setRoleFeatures] = useState<string[] | null>(null)

  useEffect(() => {
    if (!scenario) return
    fetch(`/api/scenarios/${encodeURIComponent(scenario)}`).then(r => r.json()).then(setData).catch(() => setData(null))
  }, [scenario])

  useEffect(() => {
    if (!role) { setRoleFeatures(null); return }
    fetch(`/api/roles/${encodeURIComponent(role)}`).then(r => r.json())
      .then((r: { features?: string[] }) => setRoleFeatures(r.features ?? []))
      .catch(() => setRoleFeatures(null))
  }, [role])

  if (!data) return <div className="empty">Escolha um cenário na barra de ferramentas.</div>
  const features = (data.features ?? []).filter(f => !roleFeatures || roleFeatures.includes(f))
  return (
    <div className="product">
      <header className="product-header"><strong>__PROJECT__</strong></header>
      <section className="product-body">
        <div className="card">
          <span className="tag">cenário</span>
          <strong>{data.id}</strong>
          <span>{features.length} features ligadas</span>
        </div>
        <ul className="expenses">
          {features.map(f => <li key={f}><code>{f}</code></li>)}
        </ul>
        <div className="card">
          <span className="tag">dados fake</span>
          <pre className="code" style={{ maxHeight: 320 }}>{JSON.stringify(data.data ?? {}, null, 2)}</pre>
        </div>
      </section>
    </div>
  )
}
