import { useEffect, useState } from 'react'
import { bpm } from '../lib/bpm'
import type { BpmInstance, ScreenProps } from '../lib/types'

export function HomeScreen({ role, scenario, variant }: ScreenProps) {
  const [instances, setInstances] = useState<BpmInstance[]>(() => bpm.listInstances())
  const [erro, setErro] = useState<string | null>(null)
  const defs = bpm.listDefinitions()

  useEffect(() => bpm.subscribe(() => setInstances(bpm.listInstances())), [])

  function iniciar(processId: string) {
    setErro(null)
    try {
      bpm.startProcess(processId, (scenario?.dados as Record<string, unknown>) ?? {}, role)
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <main className="home-screen">
      <header className="home-hero">
        <h1>Tela Inicial · __PROJECT__</h1>
        <p>
          Variante: <strong>{variant}</strong> · Papel: <strong>{role?.nome ?? role?.id ?? 'livre'}</strong> · Cenário: <strong>{scenario?.id ?? 'padrão'}</strong>
        </p>
      </header>

      {erro && <div className="alert-error">{erro}</div>}

      <section className="home-grid">
        <div className="panel">
          <h2>Ações que iniciam Processos BPM</h2>
          <div className="action-list">
            {defs.map((d) => (
              <button key={d.id} type="button" className="primary" onClick={() => iniciar(d.id)}>
                Iniciar `{d.id}`
              </button>
            ))}
            {!defs.length && (
              <p className="muted">Adicione processos em <code>src/data/processes/</code> com <code>proto_write</code>.</p>
            )}
          </div>
        </div>

        <div className="panel">
          <h2>Status dos Processos na Tela ({instances.length})</h2>
          {instances.map((inst) => (
            <div key={inst.instanceId} className="status-row">
              <div>
                <strong>{inst.processId}</strong> <span className="muted">{inst.instanceId}</span>
                <div className="muted">Passo: {inst.passoAtual ?? 'finalizado'} · {inst.status} ({inst.progresso}%)</div>
              </div>
              {inst.status === 'em-andamento' && (
                <button type="button" onClick={() => bpm.advance(inst.instanceId, {}, role)}>Continuar</button>
              )}
              {inst.aguardandoEvento && (
                <button type="button" onClick={() => bpm.emitEvent(inst.aguardandoEvento!, {}, 'ui')}>
                  Receber `{inst.aguardandoEvento}`
                </button>
              )}
            </div>
          ))}
          {!instances.length && <p className="muted">Nenhum processo iniciado ainda.</p>}
        </div>
      </section>

      {scenario?.dados && (
        <section className="panel">
          <h2>Dados do Cenário Ativo</h2>
          <pre>{JSON.stringify(scenario.dados, null, 2)}</pre>
        </section>
      )}
    </main>
  )
}
