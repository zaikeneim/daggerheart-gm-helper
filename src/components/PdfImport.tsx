import { useEffect, useMemo, useRef, useState } from 'react'
import { bookLabel, bookOfId, CORE_BOOK, detectBookId, withBookIds, withoutOtherBookDuplicates } from '../import/bookSource.ts'
import { importFromPdf, type ImportProgress, type PdfImportResult } from '../import/pdfImport.ts'
import { putBlob } from '../storage/blobStore.ts'
import { saveBookIndex } from '../storage/bookIndex.ts'
import { useStore } from '../store/useStore.ts'
import { bookImportPreview, COLLECTION_LABELS } from '../import/bookPreview.ts'
import { confirmFileLang } from './fileLanguage.ts'
import { t } from '../i18n/i18n.ts'

const LANG_LABEL = { it: 'edizione italiana', en: 'edizione inglese' }

/** Import del compendio dal manuale; initialFile arriva dall'import unico o da un file trascinato */
export function PdfImport({ initialFile }: { initialFile?: File } = {}) {
  const replaceImported = useStore((s) => s.replaceImported)
  const addLog = useStore((s) => s.addLog)
  const [progress, setProgress] = useState<ImportProgress | null>(null)
  const [result, setResult] = useState<PdfImportResult | null>(null)
  const [error, setError] = useState('')
  const [applied, setApplied] = useState(false)
  const [withIndex, setWithIndex] = useState(true)
  const [fileName, setFileName] = useState('')
  const [skipped, setSkipped] = useState(0)
  const [edition, setEdition] = useState(''), [publicationDate, setPublicationDate] = useState(''), [confirmedSignature, setConfirmedSignature] = useState('')
  const current = useStore((s) => s)
  const book = result ? detectBookId(result, fileName) : CORE_BOOK
  const previous = current.sourceEditions?.[book]
  const preview = useMemo(() => result ? bookImportPreview(result, current, book) : null, [result, current, book])
  // il manuale base è già nel compendio: l'SRD lo sostituirebbe con i suoi testi inglesi
  const hasCore = useStore((s) => s.adversaries.some((a) => a.source === 'import' && bookOfId(a.id) === CORE_BOOK))

  async function onFile(file: File | undefined) {
    if (!file) return
    setError('')
    setResult(null)
    setApplied(false)
    setFileName(file.name)
    setEdition(''); setPublicationDate(''); setConfirmedSignature('')
    try {
      const r = await importFromPdf(file, setProgress, withIndex)
      // il controllo della lingua spetta all'app; l'anteprima resta comunque da confermare
      if (!(await confirmFileLang(r.lang, { pdf: true, keeps: t('avversari, carte, equipaggiamento e testi delle regole resteranno nella lingua del manuale; tipi, tratti, portate e domini seguono l’app.') }))) return
      setResult(r)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setProgress(null)
    }
  }

  const started = useRef(false)
  useEffect(() => {
    if (!initialFile || started.current) return
    started.current = true
    void onFile(initialFile)
  })

  async function apply() {
    if (!result) return
    const freshPreview = bookImportPreview(result, useStore.getState(), book)
    if (freshPreview.replaces && confirmedSignature !== freshPreview.signature) return setError('Conferma il confronto aggiornato prima di sostituire questa fonte.')
    const { adversaries, environments, domainCards, weapons, armors, loot, maps, index } = result
    // mappe nell'archivio locale (IndexedDB), collegate ai frame con lo stesso nome
    const mapKeys = new Map<string, string>()
    for (const m of maps) {
      const key = `map:${m.frameSlug}`
      try {
        await putBlob(key, m.blob)
        mapKeys.set(m.frameSlug, key)
      } catch {
        /* senza IndexedDB i frame restano senza mappa */
      }
    }
    const campaignFrames = result.campaignFrames.map((f) => {
      const key = mapKeys.get(f.id.replace(/^imp-frame-/, ''))
      return key ? { ...f, mapKey: key } : f
    })
    // i supplementi hanno ID propri: reimportare un libro non cancella gli altri;
    // ciò che un altro libro ha già (l'SRD contiene Hope & Fear) non si duplica
    const state = useStore.getState()
    const finalPreview = bookImportPreview(result, state, book)
    if (finalPreview.replaces && confirmedSignature !== finalPreview.signature) return setError('Il compendio è cambiato durante la preparazione: verifica di nuovo il confronto.')
    let dropped = 0
    const tag = <T extends { id: string; name: string; source: string; tier?: number }>(items: T[], existing: readonly T[]) => {
      const { kept, skipped } = withoutOtherBookDuplicates(withBookIds(items, book), existing, book)
      dropped += skipped.length
      return kept
    }
    replaceImported(
      {
        adversaries: tag(adversaries, state.adversaries).map((adversary) => ({
          ...adversary,
          portraitKey: state.adversaries.find((existing) => existing.id === adversary.id)?.portraitKey,
        })),
        environments: tag(environments, state.environments),
        domainCards: tag(domainCards, state.domainCards),
        weapons: tag(weapons, state.weapons),
        armors: tag(armors, state.armors),
        loot: tag(loot, state.loot),
        campaignFrames: tag(campaignFrames, state.campaignFrames),
        beastforms: tag(result.beastforms, state.beastforms),
      },
      book,
    )
    setSkipped(dropped)
    useStore.setState({ sourceEditions: { ...useStore.getState().sourceEditions, [book]: { bookId: book, fileName, lang: result.lang, edition: edition.trim(), publicationDate, importedAt: Date.now(), kind: result.srd ? 'srd' : 'book' } } })
    if (index) {
      try {
        await saveBookIndex(index, book)
      } catch {
        /* la ricerca nel manuale resterà non disponibile */
      }
    }
    addLog('note', `Importati dal${result.srd ? "l'SRD" : ` ${bookLabel(book, fileName)}`} (${LANG_LABEL[result.lang]}): ${summary(result)}${dropped ? `; ${dropped} già presenti da un altro libro, saltati` : ''}`)
    setApplied(true)
  }

  const total = result
    ? result.adversaries.length + result.environments.length + result.domainCards.length + result.weapons.length + result.armors.length + result.loot.length + result.campaignFrames.length + result.beastforms.length
    : 0

  return (
    <div className="stack">
      <p>
        Seleziona il PDF del manuale base di Daggerheart, <b>edizione italiana o inglese</b>, oppure l’<b>SRD</b> gratuito (daggerheart.com/srd) se non hai il manuale: l'app legge avversari, ambienti, carte dominio, armi, armature, bottino, Forme Bestiali del Druido e modelli di campagna con le mappe <b>direttamente nel browser</b>. Il file non viene caricato da nessuna parte e i dati restano solo su questo computer.
      </p>
      <label className="row tight">
        <input type="checkbox" checked={withIndex} onChange={(e) => setWithIndex(e.target.checked)} disabled={!!progress} />
        <span>Conserva il testo del manuale per la ricerca rapida nelle regole</span>
      </label>
      <input type="file" accept="application/pdf,.pdf" onChange={(e) => onFile(e.target.files?.[0])} disabled={!!progress} aria-label="PDF del manuale o di un supplemento" />
      {Object.values(current.sourceEditions ?? {}).length > 0 && <details><summary>Fonti del compendio · {Object.keys(current.sourceEditions ?? {}).length}</summary>{Object.values(current.sourceEditions ?? {}).map((s) => <p key={s.bookId}><b>{s.fileName}</b> · {s.lang.toUpperCase()} · edizione {s.edition || 'non dichiarata'}{s.publicationDate && ` · pubblicata ${s.publicationDate}`} · importata {new Date(s.importedAt).toLocaleDateString('it-IT')}</p>)}</details>}
      {progress && (
        <div className="stack tight">
          <small className="muted">
            {progress.phase === 'loading' && 'Apertura del PDF… (con file grandi può volerci qualche secondo)'}
            {progress.phase === 'reading' && `Lettura pagine ${progress.done}/${progress.total}`}
            {progress.phase === 'parsing' && 'Analisi delle schede…'}
            {progress.phase === 'maps' && `Mappe dei modelli di campagna ${progress.done + 1}/${progress.total}`}
          </small>
          <div className="progress">
            <div style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
          </div>
        </div>
      )}
      {error && <div className="callout fear">Errore: {error}</div>}
      {result && (
        <div className="callout stack tight">
          <span>
            {result.srd ? <><b>SRD</b> (regole gratuite al posto del manuale base, con anche Hope & Fear)</> : book === CORE_BOOK ? 'Manuale base' : <>Supplemento <b>{bookLabel(book, fileName)}</b></>}, <b>{LANG_LABEL[result.lang]}</b>. Trovati: {summary(result)}
            {result.index && `, testo di ${result.index.pages.length} pagine per la ricerca`}.
          </span>
          {result.warnings.length > 0 && (
            <details>
              <summary>{result.warnings.length} avvisi</summary>
              <ul>
                {result.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </details>
          )}
          {!applied && preview && <>
            <div className="fields"><label className="field">Edizione/versione dichiarata (facoltativa)<input value={edition} onChange={(e) => setEdition(e.target.value)} placeholder="Come indicata dal libro, non dal nome del file" /></label><label className="field">Data della pubblicazione (facoltativa)<input type="date" value={publicationDate} onChange={(e) => setPublicationDate(e.target.value)} /></label></div>
            {preview.replaces && <p className="callout warn">Questa fonte sostituisce i dati dello stesso libro. {previous ? `Presente: ${previous.lang.toUpperCase()}, edizione ${previous.edition || 'non dichiarata'}. In arrivo: ${result.lang.toUpperCase()}.` : 'Edizione precedente non registrata: non viene indovinata.'} PG e incontri conservano le proprie copie; controlla le differenze prima di confermare.</p>}
            <table aria-label="Confronto del compendio"><thead><tr><th>Raccolta</th><th>Nuovi</th><th>Modificati</th><th>Rimossi</th><th>Invariati</th><th>Doppioni saltati</th></tr></thead><tbody>{preview.counts.map((c) => <tr key={c.key}><th>{COLLECTION_LABELS[c.key]}</th><td>{c.added}</td><td>{c.changed}</td><td>{c.removed}</td><td>{c.unchanged}</td><td>{c.skipped}</td></tr>)}</tbody></table>
            <small>Gli automatismi di gioco non vengono riscritti importando un testo diverso. Lingua rilevata, edizione dichiarata e regole implementate sono informazioni distinte.</small>
            {preview.replaces && <label><input type="checkbox" checked={confirmedSignature === preview.signature} onChange={(e) => setConfirmedSignature(e.target.checked ? preview.signature : '')} />Ho verificato lingua, edizione e sostituzioni di questa fonte</label>}
          </>}
          {result.srd && hasCore && !applied && (
            <small className="callout warn">Il manuale base è già nel compendio: l’SRD ne prende il posto, con nomi e testi inglesi. Se hai il manuale (anche italiano), è meglio tenerlo e importare a parte solo Hope &amp; Fear.</small>
          )}
          {applied ? (
            <span className="tag ok">
              Importazione completata{skipped > 0 && ` (${skipped} già presenti da un altro libro, saltati)`}
            </span>
          ) : (
            <div className="row">
              <button className="primary" onClick={apply} disabled={total === 0 || !!(preview?.replaces && confirmedSignature !== preview.signature)}>
                Aggiungi al compendio
              </button>
              <small className="muted">
                {book === CORE_BOOK
                  ? "Sostituisce solo i dati importati in precedenza dal manuale base (anche se dall'altra edizione); supplementi ed elementi personalizzati restano."
                  : 'Si aggiunge al manuale base: sostituisce solo i dati importati in precedenza da questo stesso supplemento.'}
              </small>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** «1 arma», «3 armi» */
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function summary(r: PdfImportResult): string {
  return [
    count(r.adversaries.length, 'avversario', 'avversari'),
    count(r.environments.length, 'ambiente', 'ambienti'),
    count(r.domainCards.length, 'carta dominio', 'carte dominio'),
    count(r.weapons.length, 'arma', 'armi'),
    count(r.armors.length, 'armatura', 'armature'),
    `${r.loot.length} oggetti e scorte`,
    count(r.campaignFrames.length, 'modello di campagna', 'modelli di campagna'),
    ...(r.beastforms.length ? [count(r.beastforms.length, 'forma bestiale', 'forme bestiali')] : []),
    count(r.maps.length, 'mappa', 'mappe'),
  ].join(', ')
}
