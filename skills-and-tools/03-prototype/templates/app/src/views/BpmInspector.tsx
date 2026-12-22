import { useState } from 'react'
import { bpm } from '../lib/bpm'
import type { BpmEventRecord, BpmInstance } from '../lib/types'

interface Props {
  instances: BpmInstance[]
  events: BpmEventRecord[]
  onClose: () => void
}

export function BpmInspector({ instances, events, onClose }: Props) {
  const [customEvent, setCustomEvent] = useState('')
  const defs = bpm.listDefinitions()

  function triggerExternalEvent(eventName: string) {
    if (!eventName.trim()) return
    bpm.emitEvent(eventName.trim(), { simuladoEm: new Date().toISOString() }, 'inspetor-bpm')
    setCustomEvent('')
  }

  return (
    <aside className="bpm-drawer">
      <div className="bpm-header">
        <strong>Inspetor de Processos BPM (fake)</strong>
        <div className="bpm-actions">
          <button type="button" onClick={() => bpm.reset()}>Limpar</button>
          <button type="button" onClick={onClose}>Fechar</button>
        </div>
      </div>

      <section className="bpm-section">
        <h4>Processos disponíveis ({defs.length})</h4>
        <div className="bpm-chips">
          {defs.map((d) => (
            <button key={d.id} type="button" onClick={() => bpm.startProcess(d.id)}>
              ▶ {d.id}
            </button>
          ))}
          {!defs.length && <span className="muted">Nenhum processo em src/data/processes/.</span>}
        </div>
      </section>

      <section className="bpm-section">
        <h4>Instâncias ({instances.length})</h4>
        {instances.map((inst) => (
          <div key={inst.instanceId} className="bpm-card">
            <div className="bpm-card-head">
              <code>{inst.instanceId}</code>
              <span className={`badge ${inst.status}`}>{inst.status} · {inst.progresso}%</span>
            </div>
            <div className="bpm-progress"><span style={{ width: `${inst.progresso}%` }} /></div>
            <div className="bpm-meta">
              Passo: <code>{inst.passoAtual ?? '—'}</code>
              {inst.aguardandoEvento && (
                <button type="button" className="mini" onClick={() => triggerExternalEvent(inst.aguardandoEvento!)}>
                  ⚡ Simular "{inst.aguardandoEvento}"
                </button>
              )}
              {inst.status === 'em-andamento' && (
                <button type="button" className="mini" onClick={() => bpm.advance(inst.instanceId)}>
                  Avançar passo →
                </button>
              )}
            </div>
            <details open>
              <summary>Variáveis do processo</summary>
              <pre>{JSON.stringify(inst.variaveis, null, 2)}</pre>
            </details>
          </div>
        ))}
        {!instances.length && <p className="muted">Clique em uma ação da tela ou inicie um processo acima.</p>}
      </section>

      <section className="bpm-section">
        <h4>Injetar evento externo fake</h4>
        <div className="bpm-event-form">
          <input
            value={customEvent}
            onChange={(e) => setCustomEvent(e.target.value)}
            placeholder="nome-do-evento"
          />
          <button type="button" onClick={() => triggerExternalEvent(customEvent)}>Emitir</button>
        </div>
        <ul className="bpm-events">
          {events.slice(0, 12).map((ev) => (
            <li key={ev.id}>
              <code>{ev.evento}</code> <span className="muted">({ev.origem})</span>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  )
}
