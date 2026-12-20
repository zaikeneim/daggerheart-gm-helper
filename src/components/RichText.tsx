/** Testo a blocchi: "## titolo", "### sottotitolo", "• elenco", paragrafi separati da riga vuota. */
export function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/)
  return (
    <div className="rich">
      {blocks.map((b, i) => {
        if (b.startsWith('## ')) return <h4 key={i}>{b.slice(3)}</h4>
        if (b.startsWith('### ')) return <h5 key={i}>{b.slice(4)}</h5>
        if (b.startsWith('•')) {
          const items = b.split('\n').map((l) => l.replace(/^•\s*/, ''))
          return (
            <ul key={i}>
              {items.map((it, j) => (
                <li key={j}>{it}</li>
              ))}
            </ul>
          )
        }
        return (
          <p key={i} style={{ whiteSpace: 'pre-line' }}>
            {b}
          </p>
        )
      })}
    </div>
  )
}
