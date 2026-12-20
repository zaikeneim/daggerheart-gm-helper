import { useCallback, useEffect, useRef, useState } from 'react'
import { confirmDialog } from '../components/ui/dialogStore.ts'
import { useRoute } from '../router.ts'
import { useStore } from '../store/useStore.ts'
import { entries, game, officialSources, paths } from './daggerheart.ts'
import { ExercisesView } from './ExercisesView.tsx'
import { readAcademy, writeAcademy } from './library.ts'
import { adopted, campaignRules, complete, latestSources, newStudy, progress, publishedEntries, searchEntries, setOptional, visit, type Filters } from './learning.ts'
import { AUDIENCES, KINDS, LEVELS, type AcademyState, type CampaignRuleset, type Entry, type Source } from './model.ts'
import { readings } from './readings.ts'
import { SourcesView } from './SourcesView.tsx'
import { CampaignAcademy } from './CampaignAcademy.tsx'
import { Citations } from './Citations.tsx'
import { entryUrl, url } from './routes.ts'
import { StudyBackup } from './StudyBackup.tsx'
import { requireAcademyCampaign } from './campaignIdentity.ts'
import './academy.css'

export type SaveAcademy = (change: (state: AcademyState) => void) => Promise<boolean>
const SECTIONS: Record<string, string> = {
  studio: 'Percorsi di studio', tavolo: 'Al tavolo', ...KINDS, compendio: 'Compendio delle regole',
  guida: 'Guida da leggere', esercizi: 'Esercitazioni', fonti: 'Manuali e fonti', progressi: 'Progressi', campagna: 'Regole e sessioni della campagna',
}
const SIDEBAR = [
  ['Impara', ['studio', 'inizio', 'principio', 'giocatore', 'gm', 'guida', 'esempio', 'esercizi']],
  ['Consulta', ['tavolo', 'fondamentale', 'compendio', 'avanzata', 'opzionale', 'glossario']],
  ['Organizza', ['fonti', 'progressi', 'campagna']],
] as const

function useAcademy() {
  const [state, setState] = useState<AcademyState>()
  const [error, setError] = useState('')
  const channel = useRef<BroadcastChannel>(null)
  const lastRead = useRef(0)
  const refresh = useCallback(async () => {
    const token = ++lastRead.current
    try {
      const current = await readAcademy()
      if (token === lastRead.current) { setState(current); setError('') }
    } catch (problem) {
      if (token === lastRead.current) setError(problem instanceof Error ? problem.message : 'L’archivio locale non è disponibile.')
    }
  }, [])
  useEffect(() => {
    // Indicizzazione locale asincrona. Il timer permette anche di annullare il primo
    // caricamento di StrictMode senza invalidare quello della sottoscrizione attiva.
    const timer = window.setTimeout(() => { void refresh() }, 0)
    if (typeof BroadcastChannel !== 'function') return () => window.clearTimeout(timer)
    const sync = new BroadcastChannel('daggerheart-academy')
    channel.current = sync
    sync.onmessage = () => { void refresh() }
    return () => { window.clearTimeout(timer); channel.current = null; sync.close() }
  }, [refresh])
  const refreshSources = useCallback(async () => {
    channel.current?.postMessage('updated')
    await refresh()
  }, [refresh])
  const save: SaveAcademy = useCallback(async (change) => {
    try {
      await writeAcademy(change)
      channel.current?.postMessage('updated')
      await refresh()
      return true
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Salvataggio locale non riuscito.')
      return false
    }
  }, [refresh])
  return { state, save, error, refresh, refreshSources }
}

function EntryLinks({ ids, entries: catalog }: { ids: string[]; entries: Entry[] }) {
  return <ul className="academy-link-list">{ids.flatMap((id) => {
    const entry = catalog.find((item) => item.id === id)
    return entry ? [<li key={id}><a href={entryUrl(id)}>{entry.title}</a></li>] : []
  })}</ul>
}

function Tile({ entry, note }: { entry: Entry; note?: string }) {
  return <article className="academy-tile">
    <small className="academy-kicker">{entry.kind === 'glossario' ? 'Glossario' : LEVELS[entry.level]} · {entry.nature}{entry.gmOnly ? ' · Riservato al GM' : ''}</small>
    <h3><a href={entryUrl(entry.id)}>{entry.title}</a></h3>
    <p>{entry.summary}</p>{note && <small className="tag">{note}</small>}
  </article>
}

function Catalogue({ items, initialKind, query, sources, table, rules }: {
  items: Entry[]; initialKind?: string; query: string; sources: Source[]; table: boolean; rules: CampaignRuleset
}) {
  const [filters, setFilters] = useState<Filters>({})
  const match = searchEntries(items, query, { ...filters, kind: initialKind || filters.kind })
  return <>
    {!initialKind && <div className="academy-filters">
      {([
        ['kind', 'Categoria', KINDS], ['audience', 'Destinatario', AUDIENCES],
        ['level', 'Difficoltà', LEVELS], ['source', 'Manuale o fonte', Object.fromEntries(latestSources(sources).map((source) => [source.id, source.title]))],
      ] as const).map(([key, title, labels]) => <label key={key}>{title}
        <select value={filters[key] ?? ''} onChange={(e) => setFilters({ ...filters, [key]: e.currentTarget.value })}>
          <option value="">Qualsiasi</option>{Object.entries(labels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>)}
    </div>}
    <p className="muted" role="status">{match.length} risultati{table ? ' pertinenti alla campagna' : ''}</p>
    <div className={table ? 'academy-quick' : 'academy-grid'}>{match.map((entry) => table
      ? <details key={entry.id} className="academy-tile"><summary>{entry.title}</summary>
        <p>{entry.summary}</p>{entry.steps && <ol>{entry.steps.map((step) => <li key={step}>{step}</li>)}</ol>}
        <a href={entryUrl(entry.id)}>Apri scheda completa</a>
      </details>
      : <Tile key={entry.id} entry={entry} note={entry.kind === 'opzionale' ? adopted(entry, rules) ? 'Adottata' : 'Disponibile' : undefined} />)}</div>
  </>
}

function Article({ entry, entries: catalog, state, sources, save, campaignId }: {
  entry: Entry; entries: Entry[]; state: AcademyState; sources: Source[]; save: SaveAcademy; campaignId: string
}) {
  const revision = publishedEntries(state.contents).find((row) => row.entry.id === entry.id)
  const isDone = state.study.done.includes(entry.id)
  const bookmark = state.study.bookmarks.includes(entry.id)
  const optional = entry.kind === 'opzionale'
  const active = adopted(entry, campaignRules(state, campaignId))
  const glossary = catalog.filter((term) => term.kind === 'glossario' && (
    term.related?.includes(entry.id) || entry.terms?.some((alias) => [term.title, ...(term.terms ?? [])].some((word) => word.toLowerCase() === alias.toLowerCase()))
  ))
  useEffect(() => { void save((next) => visit(next.study, entry.id)) }, [entry.id, save])
  return <article className="academy-text" aria-label={entry.title}>
    <small className="academy-kicker">{entry.nature} · {AUDIENCES[entry.audience]} · {LEVELS[entry.level]}{entry.gmOnly ? ' · Riservato al GM' : ''}</small>
    <p className="academy-lede">{entry.summary}</p>
    {revision && <p className="academy-note">Revisione locale {revision.version} · {revision.status} · {revision.date.slice(0, 10)}</p>}
    {optional && <p className="academy-note">
      <strong>{active ? 'Adottata nella campagna' : 'Disponibile, da adottare'}</strong>{' '}
      <button onClick={() => void save((next) => {
        requireAcademyCampaign(campaignId)
        const rules = next.campaigns[campaignId] = campaignRules(next, campaignId)
        setOptional(rules, entry, !adopted(entry, rules))
      })}>{active ? 'Disattiva regola' : 'Adotta nella campagna'}</button>
    </p>}
    <div className="row academy-actions">
      <button aria-pressed={bookmark} onClick={() => void save((next) => {
        const list = next.study.bookmarks
        next.study.bookmarks = list.includes(entry.id) ? list.filter((id) => id !== entry.id) : [...list, entry.id]
      })}>{bookmark ? 'Rimuovi preferito' : 'Aggiungi ai preferiti'}</button>
      <button aria-pressed={isDone} onClick={() => void save((next) => complete(next.study, entry.id, !next.study.done.includes(entry.id)))}>{isDone ? 'Segna da ripassare' : 'Completa lezione'}</button>
      {!state.study.started.includes(entry.id) && <button className="ghost" onClick={() => void save((next) => complete(next.study, entry.id, false))}>Inizia lezione</button>}
    </div>
    {entry.prerequisites?.length ? <><h3>Prima di proseguire</h3><EntryLinks ids={entry.prerequisites} entries={catalog} /></> : null}
    <p className="academy-prewrap">{entry.body}</p>
    {entry.when && <p><strong>Quando applicarla</strong><br />{entry.when}</p>}
    {entry.avoid && <p><strong>Quando evitare</strong><br />{entry.avoid}</p>}
    {entry.steps && <><h3>Procedura</h3><ol>{entry.steps.map((step) => <li key={step}>{step}</li>)}</ol></>}
    {entry.example && <div className="academy-note"><strong>Esempio originale</strong><p>{entry.example}</p></div>}
    {entry.caution && <div className="academy-note"><strong>Attenzione</strong><p>{entry.caution}</p></div>}
    {glossary.length > 0 && <><h3>Glossario contestuale</h3>
      <div className="row">{glossary.map((term) => <details className="academy-tooltip" key={term.id}><summary>{term.title}</summary>
        <p>{term.summary}</p><a href={entryUrl(term.id)}>Apri nel glossario</a>
      </details>)}</div></>}
    {entry.related?.length ? <><h3>Collegamenti</h3><EntryLinks ids={entry.related} entries={catalog} /></> : null}
    <h3>Fonti</h3><Citations entry={entry} sources={sources} />
  </article>
}

export function AcademyView() {
  const { tab } = useRoute()
  const [query, setQuery] = useState('')
  const { state, save, error, refresh, refreshSources } = useAcademy()
  const campaignId = useStore((s) => s.activeCampaignId)
  const campaign = useStore((s) => s.campaign)
  const [raw = 'studio', id, locator] = (tab ?? 'studio').split('~', 3)
  const section = Object.hasOwn(SECTIONS, raw) ? raw : 'studio'
  const heading = useRef<HTMLHeadingElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const live = state ? publishedEntries(state.contents) : []
  const catalog = [...entries, ...live.map((revision) => revision.entry)]
  const selected = raw === 'voce' ? catalog.find((item) => item.id === id) : undefined
  const searchAcross = !!query.trim() && raw !== 'tavolo'
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [tab])
  if (!state) return <section className="academy"><h1>Academy</h1>{error ? <><p role="alert">{error}</p><button onClick={() => void refresh()}>Riprova</button></> : <p role="status">Apro l’archivio locale…</p>}</section>
  const title = searchAcross ? 'Risultati della ricerca' : selected?.title ?? (raw === 'fonte' ? SECTIONS.fonti : SECTIONS[section])
  const sources = [...officialSources, ...state.sources]
  const rules = campaignRules(state, campaignId)
  const table = section === 'tavolo'
  const filtered = section === 'compendio' || table ? catalog.filter((entry) =>
    ['fondamentale', 'avanzata', 'opzionale', 'gm', 'glossario'].includes(entry.kind)
      && (!table || (adopted(entry, rules) && !live.some((row) => row.entry.id === entry.id && row.status !== 'pubblicato')))) : catalog
  return <section className="academy">
    <header className="academy-head">
      <div>
        <p className="academy-kicker">Cuore della Tavola · {game.title}</p>
        <h1>Academy</h1>
        <p>Impara il gioco, preparati a condurlo, ritrova una regola durante la sessione.</p>
      </div>
      <div className="academy-search" role="search">
        <label htmlFor="academy-search">Cerca nell’Academy</label>
        <input ref={search} id="academy-search" type="search" maxLength={240} placeholder="Es. reaction roll, Paura, spotlight" value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
        {query && <button className="small ghost" onClick={() => { setQuery(''); search.current?.focus() }}>Azzera ricerca</button>}
      </div>
    </header>
    <div className="academy-layout">
      <nav className="academy-side" aria-label="Indice dell’Academy">
        {SIDEBAR.map(([label, keys]) => <div key={label}>
          <strong>{label}</strong>
          {keys.map((key) => <a key={key} href={url(key)} onClick={() => setQuery('')} aria-current={!searchAcross && raw === key ? 'page' : undefined}>{SECTIONS[key]}</a>)}
        </div>)}
      </nav>
      <div className="academy-body" onClick={(event) => {
        if (event.target instanceof Element && event.target.closest('a[href^="#/academy"]')) setQuery('')
      }}>
        <nav className="academy-breadcrumb" aria-label="Percorso Academy"><a href={url('studio')}>Academy</a> <span aria-current="location">{title}</span></nav>
        {error && <p className="callout danger" role="alert">{error}</p>}
        <h2 tabIndex={-1} ref={heading}>{title}</h2>
        {searchAcross ? <Catalogue key="search" items={catalog} sources={sources} query={query} rules={rules} table={false} />
        : selected ? <Article entry={selected} entries={catalog} state={state} sources={sources} save={save} campaignId={campaignId} />
        : raw === 'voce' ? <p>Voce non disponibile. Potrebbe essere in revisione o archiviata.</p>
        : section === 'studio' && raw !== 'fonte' ? <>
          <p>Comincia da una scena oppure scegli un percorso. Le regole restano consultabili in qualsiasi momento.</p>
          <div className="academy-grid">
            {paths.map((path) => <section key={path.title} className="academy-tile">
              <h3>{path.title}</h3>
              <p>{progress(state.study, path.ids)} di {path.ids.length} lezioni</p>
              <progress max={path.ids.length} value={progress(state.study, path.ids)} aria-label={path.title} />
              <EntryLinks ids={path.ids} entries={catalog} />
            </section>)}
          </div>
        </>
        : section === 'guida' ? <>
          <p>Apri una lettura in una finestra separata. In quella finestra compaiono solo testo, domande ed esercizi per il gruppo.</p>
          <div className="academy-grid">{readings.map((item) => <article className="academy-tile" key={item.id}>
            <h3>{item.title}</h3><p>{item.time}</p>
            <a href={`?schermo=academy&lettura=${item.id}`} target="_blank" rel="noopener noreferrer">Apri {item.title.toLowerCase()}</a>
          </article>)}</div>
          <aside className="academy-note"><h3>Note riservate al GM</h3>
            <p>Prima di condividere lo schermo, apri la finestra della lettura e condividi solo quella. Prepara due d12 diversi e fai fare un tiro di prova a ogni persona. Le domande sul consenso non richiedono risposte pubbliche.</p>
            <EntryLinks ids={['preparare', 'principi-gm', 'tiro-azione']} entries={catalog} />
          </aside>
        </>
        : section === 'esercizi' ? <ExercisesView study={state.study} entries={catalog} sources={sources} save={save} />
        : section === 'fonti' || raw === 'fonte' ? <SourcesView key={tab} state={state} hash={id} locator={locator} save={save} refresh={refreshSources} />
        : section === 'campagna' ? <CampaignAcademy key={campaignId} campaignId={campaignId} campaign={campaign} rules={rules} catalog={catalog} save={save} />
        : section === 'progressi' ? <div className="academy-grid">
          <section className="academy-tile"><h3>Completate</h3><EntryLinks ids={state.study.done} entries={catalog} /></section>
          <section className="academy-tile"><h3>In corso</h3><EntryLinks ids={state.study.started.filter((id) => !state.study.done.includes(id))} entries={catalog} /></section>
          <section className="academy-tile"><h3>Preferiti</h3><EntryLinks ids={state.study.bookmarks} entries={catalog} /></section>
          <section className="academy-tile"><h3>Ultime consultazioni</h3><EntryLinks ids={state.study.recent} entries={catalog} /></section>
          <section className="academy-tile"><h3>Esercitazioni</h3><p>{Object.keys(state.study.attempts).length} provate · {Object.values(state.study.attempts).filter((attempt) => attempt.passed === false).length} da ripassare</p><a href={url('esercizi')}>Ripassa con le esercitazioni</a></section>
          <StudyBackup study={state.study} save={save} />
          <section className="academy-tile"><h3>Azzeramento</h3><button onClick={async () => {
            if (await confirmDialog({ title: 'Azzerare i progressi?', message: 'Azzera anche preferiti, cronologia ed esercitazioni. Fonti e campagne restano.', confirmLabel: 'Azzera', danger: true })) await save((next) => { next.study = newStudy() })
          }}>Azzera progressi</button></section>
        </div>
        : <>{table && <p className="academy-note">Campagna attiva <strong>{campaign.name}</strong> · <a href={url('progressi')}>Preferiti e cronologia</a> · <a href={url('campagna')}>Regole della campagna</a></p>}
          {table && Object.entries(rules.house).map(([id, log]) => {
            const house = log.at(-1)
            const needle = query.trim().toLocaleLowerCase('it')
            return house?.active && `${house.title} ${house.text}`.toLocaleLowerCase('it').includes(needle) ? <details key={id} className="academy-note">
              <summary>{house.title} · House rule adottata</summary><p className="academy-prewrap">{house.text}</p>
            </details> : null
          })}
          {section === 'opzionale' && <p>Le scelte valgono per <strong>{campaign.name}</strong>. Adottare una regola qui la rende visibile al tavolo. Gli automatismi di gioco restano invariati.</p>}
          <Catalogue key={section} items={filtered} sources={sources} query={query} initialKind={Object.hasOwn(KINDS, section) ? section : undefined} table={table} rules={rules} /></>}
      </div>
    </div>
  </section>
}
