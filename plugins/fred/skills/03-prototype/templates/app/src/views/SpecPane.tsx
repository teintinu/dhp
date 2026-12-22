interface Props {
  title: string
  content: string
}

export function SpecPane({ title, content }: Props) {
  return (
    <section className="spec-pane">
      <header className="spec-header">{title}</header>
      <pre>{content || 'Arquivo vazio.'}</pre>
    </section>
  )
}
