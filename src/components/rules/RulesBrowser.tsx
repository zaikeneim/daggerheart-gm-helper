import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { RULE_CATEGORIES, RULES, type RuleCategory, type RuleEntry } from '../../data/rules.ts'
import type { BookIndex, BookPage } from '../../import/book.ts'
import { CLASS_IDS, CLASSES, domainLabel } from '../../rules/constants.ts'
import { fold, loadBookIndex, searchBook } from '../../storage/bookIndex.ts'
import { Modal } from '../common.tsx'
import { Icon } from '../ui/Icon.tsx'

/** Scheda generata dai dati delle classi */
const CLASS_ENTRY: RuleEntry = {
  id: 'classi',
  cat: 'personaggi',
  title: 'Classi: domini, Evasione e PF iniziali',
  tags: ['classi', 'class', 'domini', 'evasione', 'privilegio della speranza'],
  lines: ['Il Privilegio della Speranza di ogni classe costa 3 Speranze.'],
  table: {
    head: ['Classe', 'Domini', 'Evas.', 'PF', 'Privilegio della Speranza'],
    rows: CLASS_IDS.map((id) => {
      const c = CLASSES[id]
      return [c.name, c.domains.map(domainLabel).join(', '), String(c.evasion), String(c.hp), c.hopeFeature]
    }),
  },
  book: 'classe',
}

const ALL_RULES = [...RULES, CLASS_ENTRY]

/** "**grassetto**" → <b> */
function Rich({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g)
  return (
    <>
      {parts.map((p, i) => (i % 2 === 1 ? <b key={i}>{p}</b> : <Fragment key={i}>{p}</Fragment>))}
    </>
  )
}

export function RuleCard({ rule, onBook }: { rule: RuleEntry; onBook?: (q: string) => void }) {
  const blocks: ReactNode[] = []
  let bullets: string[] = []
  const flush = () => {
    if (bullets.length) {
      blocks.push(
        <ul key={`ul${blocks.length}`}>
          {bullets.map((b, i) => (
            <li key={i}>
              <Rich text={b} />
            </li>
          ))}
        </ul>,
      )
    }
    bullets = []
  }
  for (const line of rule.lines) {
    if (line.startsWith('• ')) bullets.push(line.slice(2))
    else {
      flush()
      blocks.push(
        <p key={`p${blocks.length}`}>
          <Rich text={line} />
        </p>,
      )
    }
  }
  flush()
  return (
    <section className="panel stack tight rule-card">
      <div className="row between">
        <h3>{rule.title}</h3>
        {rule.book && onBook && (
          <button className="small ghost" onClick={() => onBook(rule.book!)} title="Cerca questo argomento nel manuale importato">
            <Icon name="book" /> Manuale
          </button>
        )}
      </div>
      {blocks}
      {rule.table && (
        <div className="table-wrap">
          <table>
            {rule.table.head && (
              <thead>
                <tr>
                  {rule.table.head.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {rule.table.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j}>{j === 0 ? <b>{c}</b> : c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function useBookIndex(): BookIndex | null | undefined {
  const [index, setIndex] = useState<BookIndex | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    const load = () => loadBookIndex().then((i) => alive && setIndex(i))
    load()
    window.addEventListener('book-index-changed', load)
    return () => {
      alive = false
      window.removeEventListener('book-index-changed', load)
    }
  }, [])
  return index
}

/** Prima riga della scheda, senza grassetti, per la versione chiusa */
function firstLine(rule: RuleEntry): string {
  return (rule.lines[0] ?? '').replace(/^• /, '').replace(/\*\*/g, '')
}

function matches(rule: RuleEntry, words: string[]): boolean {
  const hay = fold([rule.title, ...rule.tags, ...rule.lines, ...(rule.table?.rows.flat() ?? [])].join(' '))
  return words.every((w) => hay.includes(w))
}

/**
 * Riferimento rapido: schede delle regole filtrabili e, se il manuale è stato importato,
 * ricerca nel suo testo con il numero di pagina.
 */
export function RulesBrowser({
  compact,
  autoFocus,
  openId,
  onOpenChange,
}: {
  compact?: boolean
  autoFocus?: boolean
  /** Pagina intera: scheda aperta dall'indirizzo (#/regole/<id>) */
  openId?: string
  onOpenChange?: (id: string | null) => void
}) {
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState<RuleCategory | ''>('')
  const [reading, setReading] = useState<BookPage | null>(null)
  const [opened, setOpened] = useState<Set<string>>(() => new Set(openId ? [openId] : []))
  const [allOpen, setAllOpen] = useState(false)
  const index = useBookIndex()
  // una scheda chiesta dall'indirizzo si apre e si porta in vista
  const [shownId, setShownId] = useState(openId)
  if (openId !== shownId) {
    setShownId(openId)
    if (openId) setOpened((o) => new Set([...o, openId]))
  }
  useEffect(() => {
    if (openId) document.getElementById(`regola-${openId}`)?.scrollIntoView({ block: 'start' })
  }, [openId])

  const words = useMemo(() => fold(query).split(/\s+/).filter(Boolean), [query])
  const rules = ALL_RULES.filter((r) => (!cat || r.cat === cat) && (words.length === 0 || matches(r, words)))
  const hits = useMemo(() => (index && query.trim().length >= 3 ? searchBook(index, query, compact ? 8 : 20) : []), [index, query, compact])

  const bookResults = index ? (
    query.trim().length >= 3 && (
      <section className="stack tight">
        <h3>
          Nel manuale <small className="muted">({hits.length ? `${hits.length} pagine` : 'nessun risultato'})</small>
        </h3>
        {hits.map((h) => (
          <button key={h.page.page} className="book-hit" onClick={() => setReading(h.page)}>
            <span className="row between">
              <b>pag. {h.page.label}</b>
              <small className="muted">{h.page.section}</small>
            </span>
            <small>
              {h.snippet.map((s, i) => (s.mark ? <mark key={i}>{s.text}</mark> : <Fragment key={i}>{s.text}</Fragment>))}
            </small>
          </button>
        ))}
      </section>
    )
  ) : index === null ? (
    <small className="muted">Importa il PDF del manuale (Compendio o Dati → Importa) per cercare anche nel suo testo, con il numero di pagina.</small>
  ) : null

  return (
    <div className={compact ? 'stack' : 'stack rules-page'}>
      <input
        type="search"
        aria-label="Cerca nelle regole"
        autoFocus={autoFocus}
        placeholder={index ? 'Cerca una regola o nel manuale (es. "vulnerabile", "tiro combinato")…' : 'Cerca una regola (es. "vulnerabile", "riposo")…'}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="row tight">
        <button className={`small ${cat === '' ? 'active' : ''}`} onClick={() => setCat('')}>
          Tutte
        </button>
        {RULE_CATEGORIES.map((c) => (
          <button key={c.key} className={`small ${cat === c.key ? 'active' : ''}`} onClick={() => setCat(cat === c.key ? '' : c.key)}>
            {c.label}
          </button>
        ))}
      </div>
      {compact && bookResults}
      {rules.length === 0 ? (
        <small className="muted">Nessuna scheda con queste parole.</small>
      ) : compact ? (
        <div className="stack">
          {rules.map((r) => (
            <RuleCard key={r.id} rule={r} onBook={index ? setQuery : undefined} />
          ))}
        </div>
      ) : (
        <>
          <div className="row tight">
            <button className="small" onClick={() => setAllOpen((a) => !a)} aria-pressed={allOpen}>
              {allOpen ? 'Chiudi tutte' : 'Apri tutte'}
            </button>
            <small className="muted">{words.length ? 'Le schede trovate sono aperte.' : 'Tocca una scheda per leggerla.'}</small>
          </div>
          {RULE_CATEGORIES.map((c) => {
            const inCat = rules.filter((r) => r.cat === c.key)
            if (inCat.length === 0) return null
            return (
              <details key={c.key} className="rules-category" open>
                <summary>
                  <b>{c.label}</b> <span className="muted">({inCat.length})</span>
                </summary>
                <div className="grid cols-2 rules-grid">
                  {inCat.map((r) =>
                    allOpen || words.length > 0 || opened.has(r.id) ? (
                      <div key={r.id} id={`regola-${r.id}`} className="stack tight">
                        <RuleCard rule={r} onBook={index ? setQuery : undefined} />
                        {!allOpen && words.length === 0 && (
                          <button
                            className="small ghost"
                            onClick={() => {
                              setOpened((o) => new Set([...o].filter((x) => x !== r.id)))
                              if (openId === r.id) onOpenChange?.(null)
                            }}
                          >
                            Chiudi «{r.title}»
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        key={r.id}
                        id={`regola-${r.id}`}
                        className="rule-summary"
                        aria-expanded={false}
                        onClick={() => {
                          setOpened((o) => new Set([...o, r.id]))
                          onOpenChange?.(r.id)
                        }}
                      >
                        <b>{r.title}</b>
                        <small className="muted">{firstLine(r)}</small>
                      </button>
                    ),
                  )}
                </div>
              </details>
            )
          })}
        </>
      )}
      {!compact && bookResults}
      {reading && (
        <Modal title={`Manuale, pag. ${reading.label}`} onClose={() => setReading(null)} wide>
          <small className="muted">{reading.section}</small>
          <div className="reading">
            {reading.text.split('\n').map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
