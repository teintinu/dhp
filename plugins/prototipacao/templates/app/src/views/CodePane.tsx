export function CodePane({ content, language }: { content?: string; language: string }) {
  if (!content) {
    return <div className="empty">Ainda não prototipado. Peça no chat: “gere o {language} de …”.</div>
  }
  return (
    <pre className="code">
      <code>{content}</code>
    </pre>
  )
}
