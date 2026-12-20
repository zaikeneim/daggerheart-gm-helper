import type { ReactNode } from 'react'

/** Grassetto inline "**testo**" */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') && part.endsWith('**') ? <b key={i}>{part.slice(2, -2)}</b> : part))
}

/**
 * Testo di un'avventura importata: paragrafi separati da riga vuota, attacchi in
 * grassetto ("**Nome.** …") e tabelle con "|".
 */
export function AdventureText({ text }: { text: string }) {
  if (!text.trim()) return null
  return (
    <div className="rich">
      {text.split(/\n{2,}/).map((block, i) => {
        const lines = block.split('\n')
        if (lines.length > 1 && lines.every((l) => /^\s*\|.*\|\s*$/.test(l))) {
          const rows = lines.filter((l) => !/^\s*\|(\s*-{3,}\s*\|)+\s*$/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
          const [head, ...body] = rows
          return (
            <div key={i} className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {head.map((c, j) => (
                      <th key={j}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {body.map((r, j) => (
                    <tr key={j}>
                      {r.map((c, k) => (
                        <td key={k}>{c}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
        return (
          <p key={i} style={{ whiteSpace: 'pre-line' }}>
            {inline(block)}
          </p>
        )
      })}
    </div>
  )
}
