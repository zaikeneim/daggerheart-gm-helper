import { useEffect, useState, type FormEvent } from 'react'
import type { SaveAcademy } from './AcademyView.tsx'
import { Citations } from './Citations.tsx'
import { entries, officialSources } from './daggerheart.ts'
import { readDocument } from './library.ts'
import { advanceRevision, appendRevision, citationValid, latestDrafts, latestSources, publishedEntries } from './learning.ts'
import { AUDIENCES, KINDS, LEVELS, type AcademyState, type Entry, type Revision, type SourceRef, type SourceUnit, type Status } from './model.ts'
import { entryUrl } from './routes.ts'

const NATURES: Entry['nature'][] = ['regola', 'principio ufficiale', 'suggerimento didattico', 'esempio originale', 'opzionale ufficiale', 'supplemento', 'playtest', 'interpretazione', 'house rule']
const NEXT: Partial<Record<Status, [Status, string][]>> = {
  bozza: [['in-revisione', 'Invia in revisione']], generato: [['in-revisione', 'Invia in revisione']],
  'in-revisione': [['validato', 'Conferma validazione']], validato: [['pubblicato', 'Pubblica in Academy']],
  pubblicato: [['in-conflitto', 'Segnala conflitto'], ['archiviato', 'Archivia']],
  obsoleto: [['in-conflitto', 'Segnala conflitto'], ['archiviato', 'Archivia']],
  'in-conflitto': [['archiviato', 'Archivia']],
}
const pages: Record<string, number> = { 'srd-2': 224, quickstart: 39, 'errata-2025': 3 }

function EditRevision({ state, base, save, close }: { state: AcademyState; base?: Revision; save: SaveAcademy; close: () => void }) {
  const [picked, setPicked] = useState('')
  const [units, setUnits] = useState<{ hash: string; values: SourceUnit[] }>()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const sources = [...officialSources, ...latestSources(state.sources)]
  const source = sources.find((item) => item.id === picked)
  const localHash = source && !source.url ? source.hash : undefined
  useEffect(() => {
    let active = true
    if (localHash) void readDocument(localHash).then(
      (doc) => { if (active) setUnits({ hash: localHash, values: doc?.units ?? [] }) },
      () => { if (active) setProblem('Lettura della fonte non riuscita.') },
    )
    return () => { active = false }
  }, [localHash])
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    setProblem('')
    const data = new FormData(event.currentTarget)
    const str = (key: string) => String(data.get(key) ?? '').trim()
    const title = str('title'), summary = str('summary'), body = str('body')
    if (!title || !summary || !body) { setProblem('Titolo, sintesi e spiegazione sono obbligatori.'); return }
    const refs: SourceRef[] = []
    if (source) {
      const local = units?.hash === localHash ? units?.values ?? [] : []
      const selected = local.find((unit) => unit.locator === str('locator'))
      const page = str('locator')
      const ref: SourceRef = {
        source: source.id, locator: page, section: source.url ? str('section') : selected?.heading ?? '',
        ...(source.url ? {} : { hash: source.hash, printed: selected?.printed }),
      }
      if (!citationValid(ref, source, local) || (source.url && Number(page) > pages[source.id])) {
        setProblem('Seleziona una sezione valida o indica una pagina e il titolo della sezione.'); return
      }
      refs.push(ref)
    }
    const kind = str('kind') as Entry['kind']
    const nature = str('nature') as Entry['nature']
    if ((nature === 'suggerimento didattico' || nature === 'playtest' || nature === 'interpretazione') && kind === 'fondamentale') {
      setProblem('Classifica suggerimenti, playtest e interpretazioni fuori dalle regole fondamentali.'); return
    }
    if (source && (source.kind === 'playtest' || source.edition !== 'Pubblicata') && (kind !== 'opzionale' || nature !== 'playtest' && nature !== 'supplemento' && nature !== 'interpretazione')) {
      setProblem('Una fonte di playtest o di altra edizione richiede una voce opzionale e una classificazione esplicita.'); return
    }
    if ((nature === 'opzionale ufficiale' || nature === 'playtest' || nature === 'supplemento' || source?.kind === 'supplemento') && kind !== 'opzionale') {
      setProblem('Le varianti, i supplementi e il playtest vanno classificati tra le opzioni della campagna.'); return
    }
    const entry: Entry = {
      id: base?.entry.id ?? crypto.randomUUID(), title, summary, body, kind, nature,
      audience: str('audience') as Entry['audience'], level: str('level') as Entry['level'],
      gmOnly: data.has('private'), terms: str('terms').split(',').map((term) => term.trim()).filter(Boolean), refs,
    }
    setBusy(true)
    if (await save((next) => {
      if (base && latestDrafts(next.contents).find((row) => row.entry.id === base.entry.id)?.version !== base.version) throw Error('È disponibile una revisione più recente. Riapri la voce.')
      if (localHash && !next.sources.some((item) => item.hash === localHash)) throw Error('La fonte è stata rimossa.')
      appendRevision(next.contents, entry, new Date().toISOString())
    })) close()
    setBusy(false)
  }
  return <form className="academy-form" onSubmit={(event) => void submit(event)}>
    <label>Titolo voce<input name="title" required maxLength={140} defaultValue={base?.entry.title} /></label>
    <label>Sintesi<textarea name="summary" required maxLength={500} defaultValue={base?.entry.summary} rows={2} /></label>
    <label>Spiegazione originale<textarea name="body" required maxLength={8000} defaultValue={base?.entry.body} rows={5} /></label>
    <div className="row">
      <label>Sezione<select name="kind" defaultValue={base?.entry.kind ?? 'fondamentale'}>{Object.entries(KINDS).map(([id, title]) => <option value={id} key={id}>{title}</option>)}</select></label>
      <label>Classificazione<select name="nature" defaultValue={base?.entry.nature ?? 'regola'}>{NATURES.map((title) => <option key={title}>{title}</option>)}</select></label>
      <label>Difficoltà<select name="level" defaultValue={base?.entry.level ?? 'base'}>{Object.entries(LEVELS).map(([id, title]) => <option value={id} key={id}>{title}</option>)}</select></label>
      <label>Destinatario<select name="audience" defaultValue={base?.entry.audience ?? 'tutti'}>{Object.entries(AUDIENCES).map(([id, title]) => <option value={id} key={id}>{title}</option>)}</select></label>
    </div>
    <label>Sinonimi separati da virgola<input name="terms" maxLength={240} defaultValue={base?.entry.terms?.join(', ')} /></label>
    <label><input type="checkbox" name="private" defaultChecked={base?.entry.gmOnly} /> Contrassegna come riservato al GM</label>
    <label>Fonte della voce<select value={picked} onChange={(e) => setPicked(e.currentTarget.value)}>
      <option value="">Fonte da trovare</option>{sources.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.version}</option>)}
    </select></label>
    {source && (source.url
      ? <div className="row"><label>Pagina PDF<input name="locator" type="number" min={1} max={pages[source.id]} required /></label><label>Sezione citata<input name="section" required maxLength={160} /></label></div>
      : <label>Sezione citata<select name="locator" defaultValue="" required>
        <option value="">Scegli una sezione</option>
        {(units?.hash === localHash ? units?.values : [])?.filter((item) => item.text).map((item) => <option key={item.locator} value={item.locator}>{item.locator} · {item.heading}</option>)}
      </select></label>)}
    {problem && <p role="alert" className="callout danger">{problem}</p>}
    <div className="row"><button className="primary" disabled={busy}>Salva bozza</button><button type="button" onClick={close}>Annulla bozza</button></div>
  </form>
}

export function EditorialView({ state, save }: { state: AcademyState; save: SaveAcademy }) {
  const [editing, setEditing] = useState<string>()
  const drafts = latestDrafts(state.contents)
  const live = publishedEntries(state.contents)
  const sources = [...officialSources, ...state.sources]
  const ready = (revision: Revision) => revision.entry.refs.length > 0 && revision.entry.refs.every((ref) => {
    if (!ref.hash) return officialSources.some((source) => source.id === ref.source && citationValid(ref, source, []) && Number(ref.locator) <= pages[source.id])
    const current = state.sources.findLast((source) => source.id === ref.source)
    return current?.hash === ref.hash && current.validated && !!ref.section && /^(?:[1-9]\d*)$/.test(ref.locator) && Number(ref.locator) <= current.parts
  })
  const titles = entries.map((entry) => entry.title).concat(drafts.map((row) => row.entry.title))
  const duplicates = titles.filter((title, i) => titles.findIndex((value) => value.toLocaleLowerCase('it') === title.toLocaleLowerCase('it')) < i)
  return <section className="academy-tile">
    <h3>Revisione e pubblicazione locale</h3>
    <p>{drafts.filter((row) => !row.entry.refs.length).length} senza fonte · {live.filter((row) => row.status === 'obsoleto').length} obsolete · {live.filter((row) => row.status === 'in-conflitto').length} in conflitto · {duplicates.length} titoli duplicati</p>
    {!!duplicates.length && <p className="academy-note">Verifica i titoli ripetuti. {duplicates.join(' · ')}</p>}
    <p>Controlla significato, contesto e licenza prima di validare. Pubblicare qui rende la voce ricercabile in questo browser.</p>
    {editing === undefined ? <button onClick={() => setEditing('nuova')}>Nuova bozza</button> : <EditRevision key={editing}
      state={state} base={drafts.find((row) => row.entry.id === editing)}
      save={save} close={() => setEditing(undefined)} />}
    {drafts.map((row) => {
      const id = row.entry.id
      const visible = live.find((item) => item.entry.id === id)
      const outdated = !ready(row)
      return <details key={id} className="academy-note">
        <summary>{row.entry.title} · v. {row.version} · {row.status}</summary>
        {visible && <p><a href={entryUrl(id)}>Apri scheda consultabile</a> · v. {visible.version} · {visible.status}</p>}
        <p>{row.entry.summary}</p><p className="academy-prewrap">{row.entry.body}</p>
        <Citations entry={row.entry} sources={sources} />
        {outdated && <p>Fonte mancante, non verificata o superata. Controlla la fonte prima della validazione.</p>}
        <div className="row">
          <button onClick={() => setEditing(id)}>Modifica in nuova revisione</button>
          {NEXT[row.status]?.map(([target, label]) => <button key={target}
            disabled={outdated && (target === 'validato' || target === 'pubblicato')}
            onClick={() => void save((next) => {
              const exact = latestDrafts(next.contents).find((item) => item.entry.id === id)
              if (!exact || exact.version !== row.version || exact.status !== row.status) throw Error('La revisione è cambiata. Riaprila.')
              const sourceCurrent = exact.entry.refs.every((ref) => !ref.hash || next.sources.findLast((item) => item.id === ref.source && item.validated)?.hash === ref.hash && next.sources.findLast((item) => item.id === ref.source)?.hash === ref.hash)
              advanceRevision(exact, target, !outdated && sourceCurrent)
            })}>{label}</button>)}
        </div>
        <details><summary>Versioni precedenti</summary>
          {[...state.contents].reverse().filter((item) => item.entry.id === id && item.version < row.version).map((item) =>
            <details key={item.version}><summary>v. {item.version} · {item.status} · {item.date.slice(0, 10)}</summary>
              <p>{item.entry.summary}</p><p className="academy-prewrap">{item.entry.body}</p><Citations entry={item.entry} sources={sources} />
            </details>)}
        </details>
      </details>
    })}
  </section>
}
