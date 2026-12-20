import { useMemo, useState } from 'react'
import { allIdeas, IDEA_CATEGORIES, ideaText, searchIdeas, type Idea, type IdeaCategory } from '../data/ideas/index.ts'
import { useStore } from '../store/useStore.ts'
import { copyText } from '../utils.ts'
import { Icon } from './ui/Icon.tsx'

const PAGE = 50

const categoryLabel = (c: IdeaCategory) => IDEA_CATEGORIES.find((x) => x.key === c)?.label ?? c

/** Spunti di narrazione già scritti: cerca, pesca a caso, copia o aggiungi alle note. */
export function IdeasPanel() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<IdeaCategory | ''>('')
  const [shown, setShown] = useState(PAGE)
  const [drawn, setDrawn] = useState<Idea | null>(null)
  // ultimo spunto copiato o salvato, per il riscontro sul pulsante
  const [done, setDone] = useState<{ id: string; what: 'copy' | 'note' } | null>(null)
  const notes = useStore((s) => s.notes)
  const setNotes = useStore((s) => s.setNotes)
  const results = useMemo(() => searchIdeas(query, category), [query, category])
  const counts = useMemo(() => {
    const m = new Map<IdeaCategory, number>()
    for (const i of allIdeas()) m.set(i.category, (m.get(i.category) ?? 0) + 1)
    return m
  }, [])

  const filter = (q: string, c: IdeaCategory | '') => {
    setQuery(q)
    setCategory(c)
    setShown(PAGE)
  }
  const draw = () => {
    const pool = results.length ? results : allIdeas()
    setDrawn(pool[Math.floor(Math.random() * pool.length)])
  }
  const copy = async (idea: Idea) => {
    if (await copyText(ideaText(idea))) setDone({ id: idea.id, what: 'copy' })
  }
  const toNotes = (idea: Idea) => {
    setNotes(`${notes ? `${notes}\n\n` : ''}Spunto — ${categoryLabel(idea.category)}\n${ideaText(idea)}`)
    setDone({ id: idea.id, what: 'note' })
  }

  const actions = (idea: Idea) => (
    <div className="row tight">
      <button className="small ghost" onClick={() => copy(idea)} aria-label={`Copia: ${idea.text}`}>
        {done?.id === idea.id && done.what === 'copy' ? <><Icon name="check" /> Copiato</> : <><Icon name="copy" /> Copia</>}
      </button>
      <button className="small ghost" disabled={done?.id === idea.id && done.what === 'note'} onClick={() => toNotes(idea)} aria-label={`Aggiungi alle note: ${idea.text}`}>
        {done?.id === idea.id && done.what === 'note' ? 'Nelle note' : 'Aggiungi alle note'}
      </button>
    </div>
  )

  return (
    <section className="panel stack">
      <h3>Spunti pronti</h3>
      <small className="muted">
        {allIdeas().length} spunti già scritti da leggere al tavolo, senza AI: esiti, mosse di Paura, PNG, luoghi, indizi, finali e altro.
      </small>
      <div className="row">
        <input className="grow" type="search" value={query} placeholder="Cerca: locanda, nebbia, tradimento, drago…" onChange={(e) => filter(e.target.value, category)} aria-label="Cerca negli spunti" />
        <select value={category} onChange={(e) => filter(query, e.target.value as IdeaCategory | '')} aria-label="Categoria degli spunti">
          <option value="">Tutte le categorie</option>
          {IDEA_CATEGORIES.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label} ({counts.get(c.key) ?? 0})
            </option>
          ))}
        </select>
        <button className="primary" onClick={draw}>
          <Icon name="dice" /> Pesca a caso
        </button>
      </div>

      {drawn && (
        <div className="generated stack tight" aria-live="polite">
          <small className="muted">
            {categoryLabel(drawn.category)}
            {drawn.tag ? ` · ${drawn.tag}` : ''}
          </small>
          <span className="idea-drawn">{drawn.text}</span>
          {actions(drawn)}
        </div>
      )}

      <small className="muted">
        {results.length === allIdeas().length ? 'Tutti gli spunti' : `Spunti trovati: ${results.length}`}
      </small>
      <ul className="idea-list" aria-label="Elenco degli spunti">
        {results.slice(0, shown).map((idea) => {
          const label = [category ? '' : categoryLabel(idea.category), idea.tag ?? ''].filter(Boolean).join(' · ')
          return (
            <li key={idea.id}>
              {label && <small className="muted">{label}</small>}
              <span>{idea.text}</span>
              {actions(idea)}
            </li>
          )
        })}
      </ul>
      {results.length === 0 && <small className="muted">Nessuno spunto con queste parole.</small>}
      {results.length > shown && (
        <button className="ghost" onClick={() => setShown(shown + PAGE)}>
          Mostra altri ({results.length - shown})
        </button>
      )}
    </section>
  )
}
