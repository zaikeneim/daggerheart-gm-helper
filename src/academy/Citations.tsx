import type { Entry, Source } from './model.ts'
import { url } from './routes.ts'

export function Citations({ entry, sources }: { entry: Entry; sources: Source[] }) {
  if (!entry.refs.length) return <p className="academy-note">Fonte mancante. {entry.nature === 'suggerimento didattico' ? 'Definizione o consiglio didattico.' : 'Contenuto da verificare.'}</p>
  return <ul className="academy-citations" aria-label="Riferimenti alle fonti">
    {entry.refs.map((ref) => {
      const source = sources.find((item) => item.id === ref.source && (!ref.hash || item.hash === ref.hash))
      const href = source?.url ? `${source.url}#page=${ref.locator}` : ref.hash && source ? url(`fonte~${ref.hash}~${ref.locator}`) : undefined
      return <li key={`${ref.source}/${ref.locator}/${ref.section}`}>{href
        ? <a href={href} target={source?.url ? '_blank' : undefined} rel={source?.url ? 'noreferrer' : undefined}>{source?.title} · {ref.section}</a>
        : <span>Fonte non disponibile · {ref.section}</span>}
        {source?.url ? ` · PDF p. ${ref.locator}` : ''}
        {ref.printed ? ` · ${ref.hash ? 'etichetta PDF' : 'p. stampata'} ${ref.printed}` : ''}{source ? ` · v. ${source.version}` : ''}
      </li>
    })}
  </ul>
}
