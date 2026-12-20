import { useEffect, useRef, useState, type FormEvent } from 'react'
import { confirmDialog } from '../components/ui/dialogStore.ts'
import { requestPersistOnce } from '../storage/storageInfo.ts'
import type { SaveAcademy } from './AcademyView.tsx'
import { game, officialSources } from './daggerheart.ts'
import { deleteSource, readDocument, saveDocument } from './library.ts'
import { changedUnits, latestSources, searchUnits } from './learning.ts'
import { SOURCE_KINDS, type AcademyState, type SourceKind, type SourceUnit, type SourceVersion } from './model.ts'
import { url } from './routes.ts'
import { extractSource, MAX_SOURCE_BYTES, type LocalDocument } from './sources.ts'
import { EditorialView } from './EditorialView.tsx'

function ImportManual({ sources, refresh }: { sources: SourceVersion[]; refresh: () => Promise<void> }) {
  const [updates, setUpdates] = useState('')
  const [status, setStatus] = useState('')
  const [problem, setProblem] = useState('')
  const run = useRef<AbortController>(null)
  const [busy, setBusy] = useState(false)
  const [committing, setCommitting] = useState(false)
  useEffect(() => () => run.current?.abort(), [])
  const previous = sources.find((source) => source.id === updates)
  const importFile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (run.current) return
    const form = event.currentTarget
    const data = new FormData(form)
    const str = (key: string) => String(data.get(key) ?? '').trim()
    const file = data.get('document')
    if (!(file instanceof File) || !file.name) { setProblem('Seleziona un file.'); return }
    if (!str('title') || !str('edition') || !str('version') || !str('language')) { setProblem('Compila titolo, edizione, versione e lingua.'); return }
    setBusy(true)
    setStatus('Estrazione locale…')
    setProblem('')
    const controller = new AbortController()
    run.current = controller
    try {
      const { hash, format, units, warning } = await extractSource(file, controller.signal, (done, total) => setStatus(`Lettura PDF ${done} di ${total} pagine…`))
      controller.signal.throwIfAborted()
      setCommitting(true)
      setStatus('Salvataggio locale…')
      await saveDocument({
        id: previous?.id ?? crypto.randomUUID(), title: str('title'), author: str('author'), publisher: str('publisher'), system: game.title,
        edition: str('edition'), language: str('language'), version: str('version'), kind: (str('kind') || previous?.kind || 'personale') as SourceKind,
        imported: new Date().toISOString(), published: str('published') || undefined, hash, license: str('license') || undefined,
        validated: false, format, parts: units.length, warning,
      }, { file, units, warning }, previous?.hash)
      await refresh()
      void requestPersistOnce()
      setStatus(`Importazione completata · ${units.length} sezioni o pagine. ${warning ?? ''}`)
      form.reset()
      setUpdates('')
    } catch (error) {
      if (controller.signal.aborted) setStatus('Importazione annullata.')
      else { setStatus(''); setProblem(error instanceof Error ? error.message : 'Importazione non riuscita.') }
    } finally { run.current = null; setBusy(false); setCommitting(false) }
  }
  return <section className="academy-tile">
    <h3>Importa manuale privato</h3>
    <p>PDF, Markdown, TXT, HTML, JSON strutturato o DOCX. Fino a {MAX_SOURCE_BYTES / 1024 / 1024} MiB per file. Versioni e originali restano in questo browser.</p>
    <form className="academy-form" onSubmit={(e) => void importFile(e)}>
      <label>Fonte da aggiornare <select value={updates} disabled={busy} onChange={(e) => setUpdates(e.currentTarget.value)}>
        <option value="">Nuova fonte</option>{sources.map((source) => <option value={source.id} key={source.id}>{source.title}</option>)}
      </select></label>
      <fieldset key={updates} disabled={busy} className="academy-form">
        <legend>Metadati della fonte</legend>
        <label>Titolo della fonte<input name="title" defaultValue={previous?.title} maxLength={200} required /></label>
        <div className="row">
          <label>Autore<input name="author" defaultValue={previous?.author} maxLength={160} /></label>
          <label>Editore<input name="publisher" defaultValue={previous?.publisher} maxLength={160} /></label>
        </div>
        <div className="row">
          <label>Edizione<input name="edition" defaultValue={previous?.edition ?? game.edition} required readOnly={!!previous} maxLength={60} /></label>
          <label>Lingua<input name="language" defaultValue={previous?.language ?? 'it'} required readOnly={!!previous} maxLength={12} /></label>
          <label>Versione<input name="version" placeholder="Es. 1.1" maxLength={70} required /></label>
        </div>
        <div className="row">
          <label>Tipo<select name="kind" defaultValue={previous?.kind ?? 'manuale'} disabled={!!previous}>
            {Object.entries(SOURCE_KINDS).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select></label>
          <label>Pubblicato il<input type="date" name="published" /></label>
          <label>Licenza, se nota<input name="license" defaultValue={previous?.license} maxLength={160} /></label>
        </div>
        <label>File del manuale<input name="document" type="file" accept=".pdf,.md,.markdown,.txt,.html,.htm,.json,.docx" required /></label>
      </fieldset>
      <div className="row">
        <button className="primary" disabled={busy}>Importa fonte</button>
        {busy && !committing && <button type="button" onClick={() => run.current?.abort()}>Annulla importazione</button>}
      </div>
    </form>
    {status && <p role="status">{status}</p>}{problem && <p role="alert" className="callout danger">{problem}</p>}
  </section>
}

function useLocalDocument(hash: string | undefined) {
  const [result, setResult] = useState<{ hash?: string; document?: LocalDocument; error?: string }>()
  useEffect(() => {
    let active = true
    if (hash) void readDocument(hash).then(
      (document) => { if (active) setResult({ hash, document, error: document ? undefined : 'Testo locale non disponibile.' }) },
      () => { if (active) setResult({ hash, error: 'Impossibile leggere il documento.' }) },
    )
    return () => { active = false }
  }, [hash])
  return hash && result?.hash === hash ? result : undefined
}

function SourceComparison({ before, after }: { before: LocalDocument; after: LocalDocument }) {
  const changes = changedUnits(before.units, after.units)
  return <div className="academy-note">
    <p>{changes.length} sezioni o pagine cambiate. Il confronto usa la posizione nella fonte. Inserimenti iniziali possono spostare i riferimenti successivi.</p>
    {changes.slice(0, 100).map((id) => {
      const left = before.units.find((unit) => unit.locator === id)
      const right = after.units.find((unit) => unit.locator === id)
      return <details key={id}><summary>{id} · {right?.heading ?? left?.heading}</summary>
        <div className="academy-grid"><div><strong>Prima</strong><p className="academy-prewrap">{left?.text ?? 'Sezione nuova.'}</p></div>
          <div><strong>Dopo</strong><p className="academy-prewrap">{right?.text ?? 'Sezione rimossa.'}</p></div></div>
      </details>
    })}
    {changes.length > 100 && <p>Mostrate le prime 100 differenze. Consulta le versioni per le altre sezioni.</p>}
  </div>
}

function Viewer({ source, versions, locator }: { source: SourceVersion; versions: SourceVersion[]; locator?: string }) {
  const [search, setSearch] = useState('')
  const [against, setAgainst] = useState('')
  const [limit, setLimit] = useState(30)
  const active = useLocalDocument(source.hash)
  const old = useLocalDocument(against)
  const [objectUrl, setObjectUrl] = useState('')
  const original = active?.document?.file
  useEffect(() => {
    if (!original) return
    const blob = source.format === 'pdf' ? new Blob([original], { type: 'application/pdf' }) : original
    const href = URL.createObjectURL(blob)
    const timer = window.setTimeout(() => setObjectUrl(href), 0)
    return () => { window.clearTimeout(timer); URL.revokeObjectURL(href) }
  }, [original, source.format])
  const allUnits = active?.document?.units ?? []
  const matches = locator ? allUnits.filter((unit) => unit.locator === locator) : searchUnits(allUnits, search)
  const unitTitle = (unit: SourceUnit) => unit.page ? `PDF p. ${unit.page}${unit.printed ? ` · etichetta ${unit.printed}` : ''}` : `Sezione ${unit.locator}`
  return <section className="academy-tile">
    <h3>{source.title} · v. {source.version}</h3>
    <p>{source.edition} · {source.language} · {source.validated ? 'Fonte verificata dal GM' : 'Fonte non verificata'}</p>
    {source.warning && <p className="academy-note">{source.warning}</p>}
    {original && objectUrl && <p>{source.format === 'pdf'
      ? <a href={`${objectUrl}#page=${matches[0]?.page ?? 1}`} target="_blank" rel="noopener noreferrer">Apri originale PDF</a>
      : <a href={objectUrl} download={original.name}>Scarica originale privato</a>}</p>}
    {locator && <p><a href={url(`fonte~${source.hash}`)}>Tutte le sezioni della versione</a></p>}
    {!locator && <label>Cerca nel documento<input type="search" maxLength={240} value={search} onChange={(e) => { setSearch(e.currentTarget.value); setLimit(30) }} /></label>}
    {versions.length > 1 && <label>Confronta con un’altra versione<select value={against} onChange={(e) => setAgainst(e.currentTarget.value)}>
      <option value="">Nessun confronto</option>{versions.filter((item) => item.hash !== source.hash).map((item) => <option key={item.hash} value={item.hash}>{item.version} · {item.imported?.slice(0, 10)}</option>)}
    </select></label>}
    {old?.error && <p role="alert">{old.error}</p>}
    {old?.document && active?.document && <SourceComparison before={old.document} after={active.document} />}
    {!active ? <p role="status">Apro il testo locale…</p> : active.error ? <p role="alert">{active.error}</p> : <>
      <p role="status">{matches.length} sezioni trovate</p>
      {matches.slice(0, limit).map((unit) => <details className="academy-note" key={unit.locator} open={locator ? true : undefined}>
        <summary>{unit.heading} · {unitTitle(unit)}</summary>
        <p className="academy-prewrap">{unit.text || 'Nessun testo estraibile in questa pagina.'}</p>
        {source.format === 'pdf' && objectUrl && <a href={`${objectUrl}#page=${unit.page}`} target="_blank" rel="noopener noreferrer">Apri pagina originale</a>}
      </details>)}
      {matches.length > limit && <button onClick={() => setLimit(limit + 30)}>Altre sezioni</button>}
    </>}
  </section>
}

export function SourcesView({ state, hash, locator, save, refresh }: { state: AcademyState; hash?: string; locator?: string; save: SaveAcademy; refresh: () => Promise<void> }) {
  const latest = latestSources(state.sources)
  const source = state.sources.find((item) => item.hash === hash)
  const [problem, setProblem] = useState('')
  return <div className="academy-stack">
    <p>I riferimenti ufficiali si aprono sul sito dell’editore. Le copie importate, il testo estratto e le revisioni restano privati.</p>
    {hash && (source
      ? <Viewer source={source} versions={state.sources.filter((item) => item.id === source.id)} locator={locator} />
      : <p role="status">Questa versione non è nella libreria locale.</p>)}
    <section className="academy-tile"><h3>Fonti ufficiali verificate</h3><ul>{officialSources.map((item) =>
      <li key={item.id}><a href={item.url} target="_blank" rel="noreferrer">{item.title}</a> · {item.version} · {item.language}</li>)}</ul>
      <p>Il percorso usa il regolamento pubblicato. Playtest e supplementi hanno un’identità separata.</p>
    </section>
    <ImportManual sources={latest} refresh={refresh} />
    <section className="academy-tile"><h3>Libreria privata</h3>
      {!latest.length && <p>Nessun manuale importato in Academy. Gli import del compendio esistente restano disponibili in <a href="#/regole">Regole</a>.</p>}
      {latest.map((item) => <details className="academy-note" key={item.id}>
        <summary>{item.title} · {SOURCE_KINDS[item.kind]} · {item.edition}</summary>
        <ul>{state.sources.filter((version) => version.id === item.id).map((version) => <li key={version.hash}>
          <a href={url(`fonte~${version.hash}`)}>Apri v. {version.version}</a> · {version.language} · {version.parts} sezioni o pagine · {version.validated ? 'Verificata' : 'Non verificata'}
          <dl><dt>Autore ed editore</dt><dd>{version.author || 'Autore non indicato'} · {version.publisher || 'Editore non indicato'}</dd>
            <dt>Data pubblicazione e importazione</dt><dd>{version.published || 'Non indicata'} · {version.imported?.slice(0, 10)}</dd>
            <dt>Licenza</dt><dd>{version.license || 'Non indicata'}</dd><dt>SHA-256</dt><dd>{version.hash}</dd></dl>
          <button onClick={() => void save((next) => {
            const exact = next.sources.find((candidate) => candidate.hash === version.hash)
            if (exact) {
              exact.validated = !exact.validated
              if (!exact.validated) for (const row of next.contents) {
                if (!row.entry.refs.some((ref) => ref.hash === exact.hash)) continue
                if (row.status === 'pubblicato') row.status = 'obsoleto'
                if (row.status === 'validato') row.status = 'in-revisione'
              }
            }
          })}>{version.validated ? 'Revoca verifica fonte' : 'Conferma verifica fonte'}</button>
        </li>)}</ul>
        <button className="danger" onClick={async () => {
          if (!await confirmDialog({ title: `Eliminare «${item.title}»?`, message: 'Tutte le versioni e gli originali verranno eliminati. I riferimenti nelle revisioni resteranno come traccia e le pubblicazioni risulteranno obsolete.', confirmLabel: 'Elimina fonte', danger: true })) return
          try { await deleteSource(item.id); await refresh() }
          catch (error) { setProblem(error instanceof Error ? error.message : 'Eliminazione non riuscita.') }
        }}>Elimina fonte</button>
      </details>)}
      {problem && <p role="alert">{problem}</p>}
    </section>
    <EditorialView state={state} save={save} />
  </div>
}
