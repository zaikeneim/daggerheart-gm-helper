import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import type { Detection } from '../import/detectFile.ts'
import { IMPORT_ACCEPT, IMPORT_LABEL, type ImportKind } from '../import/importKinds.ts'
import type { PcSource } from '../import/pcSources.ts'
import { setCampaignMapImage, setHandoutImage } from '../store/imageActions.ts'
import { restoreBackupFile } from '../store/restoreBackup.ts'
import { uid, useStore } from '../store/useStore.ts'
import { navigate } from '../router.ts'
import { isAudioFile } from '../audio/atmosphere.ts'
import { openCampaignTab } from '../views/campaignTab.ts'
import { Modal } from './common.tsx'
import { pickImportFile, registerImportPicker, requestImport, takeImportRequest, useImportRequest } from './importRequest.ts'
import { notify } from './ui/dialogStore.ts'

// riconoscimento e destinazioni si scaricano solo quando si importa qualcosa
const AdventureImport = lazy(() => import('./adventure/AdventureImport.tsx').then((m) => ({ default: m.AdventureImport })))
const PcImportModal = lazy(() => import('./pc/PcImportModal.tsx').then((m) => ({ default: m.PcImportModal })))
const PdfImport = lazy(() => import('./PdfImport.tsx').then((m) => ({ default: m.PdfImport })))
const PrintedCardsImport = lazy(() => import('./PrintedCardsImport.tsx').then((m) => ({ default: m.PrintedCardsImport })))
const HomebrewPdfImport = lazy(() => import('./HomebrewPdfImport.tsx').then((m) => ({ default: m.HomebrewPdfImport })))
const CampaignImport = lazy(() => import('./campaign/CampaignImport.tsx').then((m) => ({ default: m.CampaignImport })))
const DiaryImport = lazy(() => import('./campaign/DiaryImport.tsx').then((m) => ({ default: m.DiaryImport })))

type Job =
  | { step: 'detecting'; file: File }
  | { step: 'choose'; file: File; options: ImportKind[] }
  | { step: 'pcs'; file: File; source: PcSource }
  | { step: 'open'; file: File; kind: 'adventure' | 'diary' | 'rulebook' | 'printed-cards' | 'homebrew' | 'campaign' | 'characters' }
  | null

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** File audio nella biblioteca dell'Atmosfera, con il collegamento per aprirla */
async function importAudio(files: File[]): Promise<void> {
  const { importAudioFiles } = await import('../audio/library.ts')
  const { added, skipped } = await importAudioFiles(files)
  if (added.length)
    notify(added.length === 1 ? `«${added[0].name}» aggiunto all’Atmosfera.` : `${added.length} tracce aggiunte all’Atmosfera.`, {
      kind: 'success',
      action: { label: 'Apri la biblioteca', run: () => navigate({ view: 'atmosphere', tab: 'biblioteca' }) },
    })
  if (skipped.length) notify(`Non sono file audio leggibili: ${skipped.join(', ')}`, { kind: 'warning' })
}

/**
 * Import unico: riconosce il file scelto con «Importa…» o trascinato in un punto qualunque
 * della pagina e apre la destinazione giusta; se non è sicuro chiede con una scelta breve.
 */
export function ImportHub() {
  const [job, setJob] = useState<Job>(null)
  const [dragging, setDragging] = useState(false)
  const seq = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    registerImportPicker(() => inputRef.current?.click())
    return () => registerImportPicker(null)
  }, [])
  const close = () => {
    seq.current++
    setJob(null)
  }

  async function proceed(file: File, kind: ImportKind, id: number) {
    try {
      if (kind === 'backup') {
        setJob(null)
        await restoreBackupFile(file)
      } else if (kind === 'map') {
        setJob(null)
        await setCampaignMapImage(file)
        notify('Mappa della campagna aggiornata.', {
          kind: 'success',
          action: { label: 'Apri la mappa', run: () => openCampaignTab('map') },
        })
      } else if (kind === 'handout') {
        setJob(null)
        await setHandoutImage(file)
        notify('Immagine pronta: la mostri dallo schermo dei giocatori.', { kind: 'success' })
      } else if (kind === 'audio') {
        setJob(null)
        await importAudio([file])
      } else if (kind === 'location') {
        setJob(null)
        const { newLocation } = await import('../rules/locations.ts')
        const { documentMarkdown } = await import('../import/documentText.ts')
        const markdown = await documentMarkdown(file)
        const { campaign, setCampaign } = useStore.getState()
        const loc = newLocation(uid('loc'), markdown, file.name)
        setCampaign({ locations: [...(campaign.locations ?? []), loc] })
        notify(`Luogo «${loc.name}» aggiunto alla campagna.`, {
          kind: 'success',
          action: { label: 'Apri i luoghi', run: () => openCampaignTab('locations') },
        })
      } else if (kind === 'pcs') {
        const { readPcSource } = await import('../import/pcSources.ts')
        const source = await readPcSource(file)
        if (seq.current === id) setJob({ step: 'pcs', file, source })
      } else {
        setJob({ step: 'open', file, kind })
      }
    } catch (e) {
      if (seq.current === id) setJob(null)
      notify(`«${file.name}» non importato: ${message(e)}`, { kind: 'error' })
    }
  }

  async function start(file: File) {
    const id = ++seq.current
    setJob({ step: 'detecting', file })
    let detection: Detection
    try {
      const { detectFile } = await import('../import/detectFile.ts')
      detection = await detectFile(file)
    } catch (e) {
      detection = { unknown: message(e) }
    }
    if (seq.current !== id) return
    if ('unknown' in detection) {
      setJob(null)
      notify(`«${file.name}»: ${detection.unknown}`, { kind: 'error' })
    } else if (detection.sure) await proceed(file, detection.kind, id)
    else setJob({ step: 'choose', file, options: detection.options })
  }

  // file scelti con «Importa…», in Dati o trascinati: arrivano dal canale dell'import
  const startRef = useRef(start)
  useEffect(() => {
    startRef.current = start
  })
  useEffect(
    () =>
      useImportRequest.subscribe((s) => {
        if (!s.file) return
        const file = takeImportRequest()
        if (file) void startRef.current(file)
      }),
    [],
  )

  // trascinamento di un file in un punto qualunque della pagina
  useEffect(() => {
    let depth = 0
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setDragging(true)
    }
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      const files = Array.from(e.dataTransfer?.files ?? [])
      // più file audio insieme vanno tutti nella biblioteca dell'Atmosfera
      if (files.length > 1 && files.every((f) => isAudioFile(f.name, f.type))) {
        void importAudio(files)
        return
      }
      if (files.length > 1) notify(`Un file alla volta: importo «${files[0].name}».`, { kind: 'info' })
      if (files[0]) requestImport(files[0])
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [])

  return (
    <Suspense
      fallback={
        <Modal title="Importa un file" onClose={close}>
          <small role="status">Preparazione dell’import…</small>
        </Modal>
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept={IMPORT_ACCEPT}
        hidden
        aria-label="File da importare"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) requestImport(file)
        }}
      />
      {dragging && (
        <div className="drop-overlay" aria-hidden>
          <div>Rilascia per importare</div>
        </div>
      )}
      {job?.step === 'detecting' && (
        <Modal title="Importa un file" onClose={close}>
          <small role="status">Riconoscimento di «{job.file.name}»…</small>
        </Modal>
      )}
      {job?.step === 'choose' && <ChooseKind job={job} onClose={close} onChoose={(kind) => void proceed(job.file, kind, seq.current)} />}
      {job?.step === 'pcs' && <PcImportModal initialSource={job.source} onClose={close} onImported={(ids) => navigate({ view: 'party', ...(ids[0] ? { id: ids[0] } : {}) })} />}
      {job?.step === 'open' && job.kind === 'adventure' && (
        <AdventureImport
          initialFile={job.file}
          onClose={close}
          onImported={() => {
            close()
            openCampaignTab('adventure')
          }}
        />
      )}
      {job?.step === 'open' && job.kind === 'diary' && (
        <DiaryImport
          initialFile={job.file}
          onClose={close}
          onImported={() => {
            close()
            openCampaignTab('history')
          }}
        />
      )}
      {job?.step === 'open' && job.kind === 'rulebook' && (
        <Modal title="Importa il compendio dal manuale" onClose={close} wide>
          <PdfImport initialFile={job.file} />
        </Modal>
      )}
      {job?.step === 'open' && job.kind === 'campaign' && <CampaignImport initialFile={job.file} onClose={close} />}
      {job?.step === 'open' && job.kind === 'characters' && <CampaignImport content="characters" initialFile={job.file} onClose={close} />}
      {job?.step === 'open' && job.kind === 'homebrew' && <HomebrewPdfImport file={job.file} onClose={close} />}
      {job?.step === 'open' && job.kind === 'printed-cards' && (
        <Modal title="Carte stampabili" onClose={close}>
          <PrintedCardsImport initialFile={job.file} />
        </Modal>
      )}
    </Suspense>
  )
}

function ChooseKind({ job, onClose, onChoose }: { job: { file: File; options: ImportKind[] }; onClose: () => void; onChoose: (kind: ImportKind) => void }) {
  const [choice, setChoice] = useState(job.options[0])
  return (
    <Modal title="Cosa contiene il file?" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          onChoose(choice)
        }}
      >
        <small className="muted">«{job.file.name}» si può importare in più modi. Scegli cosa contiene:</small>
        <fieldset className="plain stack tight">
          <legend className="sr-only">Destinazione</legend>
          {job.options.map((kind) => (
            <label key={kind}>
              <input type="radio" name="import-kind" value={kind} checked={choice === kind} onChange={() => setChoice(kind)} /> {IMPORT_LABEL[kind]}
            </label>
          ))}
        </fieldset>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose}>
            Annulla
          </button>
          <button type="submit" className="primary">
            Continua
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** Pulsante «Importa…»: sceglie un file qualunque e lo passa all'import unico */
export function ImportButton({ label = 'Importa…', className, title, ariaLabel }: { label?: ReactNode; className?: string; title?: string; ariaLabel?: string }) {
  return (
    <button className={className} title={title} aria-label={ariaLabel} onClick={pickImportFile}>
      {label}
    </button>
  )
}
