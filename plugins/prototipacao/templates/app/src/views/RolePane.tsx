import { useMemo, useState } from 'react'
import { parse } from 'yaml'

export function RolePane({ content }: { content?: string }) {
  const role = useMemo(() => {
    if (!content) return null
    try { return parse(content) as { id?: string; nome?: string; features?: string[]; desligadas?: string[] } }
    catch { return null }
  }, [content])
  const [ligadas, setLigadas] = useState<string[]>(role?.features ?? [])
  const todas = [...new Set([...(role?.features ?? []), ...(role?.desligadas ?? [])])]

  if (!content || !role) return <div className="empty">Ainda não prototipado.</div>
  return (
    <div className="role-pane">
      <header>
        <span className="tag">Role</span>
        <h2>{role.nome ?? role.id}</h2>
        <p>Ligue e desligue features para ver o efeito no protótipo.</p>
      </header>
      <ul className="toggles">
        {todas.map(id => (
          <li key={id}>
            <label>
              <input
                type="checkbox"
                checked={ligadas.includes(id)}
                onChange={e => setLigadas(v => e.target.checked ? [...v, id] : v.filter(x => x !== id))}
              />
              <code>{id}</code>
            </label>
          </li>
        ))}
      </ul>
      <pre className="code"><code>{content}</code></pre>
    </div>
  )
}
