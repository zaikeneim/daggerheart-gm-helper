import { useEffect, useRef, useState } from 'react'
import { homebrewPackageFromPdf, readHomebrewPdf, type HomebrewPdfRead } from '../import/homebrewPdf.ts'
import { mergeHomebrewPackage } from '../import/homebrewPackage.ts'
import { customClassProblems } from '../rules/classes.ts'
import { domainLabel } from '../rules/constants.ts'
import { EMPTY_HOMEBREW } from '../rules/homebrew.ts'
import { SUBCLASS_STAGE_LABEL, SUBCLASS_STAGES } from '../rules/leveling.ts'
import { navigate } from '../router.ts'
import { putBlob } from '../storage/blobStore.ts'
import { useStore } from '../store/useStore.ts'
import { Field, Modal, NumberField } from './common.tsx'
import { notify } from './ui/dialogStore.ts'
import { confirmFileLang } from './fileLanguage.ts'
import { t } from '../i18n/i18n.ts'
import { cardTypeLabel } from '../i18n/labels.ts'

type State = { step: 'reading'; done: number; total: number } | { step: 'ready'; read: HomebrewPdfRead } | { step: 'error'; message: string }

/**
 * Anteprima di classi e carte homebrew lette da un PDF con l'impaginazione ufficiale: si controlla cosa è stato
 * riconosciuto, si completano PF e domini mancanti e si aggiunge tutto alla libreria della casa.
 */
export function HomebrewPdfImport({ file, onClose }: { file: File; onClose: () => void }) {
  const [state, setState] = useState<State>({ step: 'reading', done: 0, total: 0 })
  const library = useStore((s) => s.homebrew ?? EMPTY_HOMEBREW)
  const [hp, setHp] = useState(6)
  const [origin, setOrigin] = useState('')
  const [playtest, setPlaytest] = useState(true)
  const [cardDomain, setCardDomain] = useState('')
  const [saving, setSaving] = useState(false)
  // chi apre la finestra la ricrea a ogni render: il PDF si legge una volta sola per file
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    let alive = true
    readHomebrewPdf(file, (p) => alive && setState({ step: 'reading', ...p }))
      .then(async (read) => {
        if (!alive) return
        const { content } = read
        // il controllo della lingua spetta all'app: si chiede prima di mostrare l'anteprima
        if (content.className || content.cards.length) {
          const go = await confirmFileLang(content.lang, { pdf: true, keeps: t('nomi e testi di classe e carte resteranno come scritti nel PDF.') })
          if (!alive) return
          if (!go) return closeRef.current()
        }
        setOrigin(content.source || file.name.replace(/\.pdf$/i, ''))
        setPlaytest(/playtest|\bvoid\b/i.test(`${content.source} ${file.name}`) || !content.source)
        setState({ step: 'ready', read })
      })
      .catch((e: unknown) => alive && setState({ step: 'error', message: e instanceof Error ? e.message : String(e) }))
    return () => {
      alive = false
    }
  }, [file])

  if (state.step !== 'ready')
    return (
      <Modal title="Classi e carte homebrew da PDF" onClose={onClose}>
        {state.step === 'reading' ? (
          <p role="status">Lettura di «{file.name}»{state.total ? ` · pagina ${state.done} di ${state.total}` : '…'}</p>
        ) : (
          <p role="alert">«{file.name}» non letto: {state.message}</p>
        )}
      </Modal>
    )

  const { content, images } = state.read
  const missingDomain = content.cards.some((c) => !c.domain)
  const { pack } = homebrewPackageFromPdf(content, { fileName: file.name, hp, origin, playtest, cardDomain, library })
  const cls = pack.classes[0]
  const problems = cls ? customClassProblems(cls) : []
  const empty = !cls && !content.cards.length

  async function apply() {
    setSaving(true)
    try {
      const fresh = useStore.getState()
      const result = homebrewPackageFromPdf(content, { fileName: file.name, hp, origin, playtest, cardDomain, library: fresh.homebrew ?? EMPTY_HOMEBREW })
      await Promise.all(result.imageKeys.map((key, i) => (images[i] ? putBlob(key, images[i]) : undefined)))
      useStore.setState(mergeHomebrewPackage(useStore.getState(), result.pack))
      const what = [result.pack.classes.length ? `la classe «${result.pack.classes[0].name}»` : '', result.pack.cards.length ? `${result.pack.cards.length} carte dominio` : ''].filter(Boolean).join(' e ')
      useStore.getState().addLog('note', `Homebrew da PDF: ${what} (${file.name})${playtest ? ' · playtest' : ''}`)
      notify(`Aggiunte ${what}.`, {
        kind: 'success',
        action: result.pack.classes.length ? { label: 'Apri le classi della casa', run: () => navigate({ view: 'bestiary', tab: 'classi' }) } : { label: 'Apri le carte dominio', run: () => navigate({ view: 'bestiary', tab: 'carte' }) },
      })
      onClose()
    } catch (e) {
      setSaving(false)
      notify(`Import non riuscito: ${e instanceof Error ? e.message : String(e)}`, { kind: 'error' })
    }
  }

  return (
    <Modal title="Classi e carte homebrew da PDF" onClose={onClose} wide>
      <div className="stack">
        <p className="muted">
          «{file.name}»{content.source ? ` · ${content.source}` : ''}. Testo e immagini restano in questo browser e non finiscono nel backup: per un altro
          dispositivo si reimporta il PDF.
        </p>
        {empty ? (
          <p role="alert">
            Nessuna classe o carta riconosciuta. L’import legge i PDF con l’impaginazione ufficiale: scheda della classe, carte sottoclasse e carte dominio in griglia,
            col tipo (Spell, Ability, Grimoire) a metà carta. Per altri formati crea classi e carte a mano o importa un pacchetto JSON dal Laboratorio homebrew.
          </p>
        ) : (
          <>
            {cls && (
              <section className="card stack tight" aria-labelledby="homebrew-pdf-class">
                <h3 id="homebrew-pdf-class">Classe: {cls.name}</h3>
                <p>
                  Domini: {cls.domains.filter(Boolean).map(domainLabel).join(' + ') || 'non letti'}
                  {pack.domains.length > 0 && ` (nuovi: ${pack.domains.map((d) => d.name).join(', ')})`} · Evasione {cls.evasion}
                  {content.evasion === undefined && ' (non letta: controlla)'}
                </p>
                <div className="fields">
                  <NumberField label="Punti Ferita iniziali" value={hp} min={3} max={9} onChange={setHp} />
                </div>
                <small className="muted">La scheda disegna i PF come caselle: il numero non si legge dal PDF, controllalo.</small>
                {cls.hopeFeature.name && <p>Privilegio della Speranza: {cls.hopeFeature.name}</p>}
                {cls.features.length > 0 && <p>Privilegi di classe: {cls.features.map((f) => f.name || 'senza nome').join(', ')}</p>}
                {cls.subclasses.length > 0 && (
                  <ul>
                    {cls.subclasses.map((s) => (
                      <li key={s.name}>
                        {s.name}: {SUBCLASS_STAGES.filter((stage) => s.stages?.[stage]?.length).map((stage) => SUBCLASS_STAGE_LABEL[stage]).join(', ') || 'nessuno stadio letto'}
                      </li>
                    ))}
                  </ul>
                )}
                {(cls.backgroundQuestions?.length ?? 0) > 0 && (
                  <p>
                    {cls.backgroundQuestions!.length === 1 ? '1 domanda' : `${cls.backgroundQuestions!.length} domande`} sul passato; legami e consigli della guida nelle note.
                  </p>
                )}
                {problems.length > 0 && (
                  <ul className="muted">
                    {problems.map((p) => (
                      <li key={p}>{p} Si corregge dopo, dall’editor della classe.</li>
                    ))}
                  </ul>
                )}
              </section>
            )}
            {content.cards.length > 0 && (
              <section className="card stack tight" aria-labelledby="homebrew-pdf-cards">
                <h3 id="homebrew-pdf-cards">Carte dominio: {pack.cards.length}</h3>
                <p className="muted">Ogni carta conserva l’immagine ritagliata dal PDF.</p>
                {missingDomain && (
                  <Field label="Dominio delle carte senza etichetta">
                    <input value={cardDomain} onChange={(e) => setCardDomain(e.target.value)} list="homebrew-pdf-domains" />
                  </Field>
                )}
                <datalist id="homebrew-pdf-domains">
                  {[...new Set([...content.domains, ...library.domains.map((d) => d.name)])].map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
                <ul className="homebrew-pdf-cards">
                  {pack.cards.map((card) => (
                    <li key={card.id}>
                      Liv. {card.level} · {card.name} <small className="muted">({domainLabel(card.domain) || 'senza dominio'}, {cardTypeLabel(card.type)}, richiamo {card.recallCost})</small>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div className="fields">
              <Field label="Origine">
                <input value={origin} onChange={(e) => setOrigin(e.target.value)} />
              </Field>
            </div>
            <label>
              <input type="checkbox" checked={playtest} onChange={(e) => setPlaytest(e.target.checked)} /> Contenuto di playtest, non regole ufficiali stabili
            </label>
            <small className="muted">Un nuovo import dello stesso PDF aggiorna classe e carte; le carte già presenti con lo stesso nome e dominio non si duplicano.</small>
          </>
        )}
        <div className="row">
          {!empty && (
            <button className="primary" disabled={saving || (missingDomain && !cardDomain.trim())} onClick={() => void apply()}>
              Aggiungi alla libreria
            </button>
          )}
          <button className="ghost" onClick={onClose}>
            {empty ? 'Chiudi' : 'Annulla'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
