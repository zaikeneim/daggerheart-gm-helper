import { useEffect, useRef, useState } from 'react'
import { readPrintedCards } from '../import/printedCards.ts'
import { guessLang } from '../import/vocab.ts'
import { confirmFileLang } from './fileLanguage.ts'
import { t } from '../i18n/i18n.ts'
import { cardImageKey, clearPrintedCards, saveCardImage, savePrintedCardsIndex, usePrintedCards } from '../storage/printedCards.ts'
import { deleteBlob } from '../storage/blobStore.ts'
import { confirmDialog } from './ui/dialogStore.ts'

const KIND_LABEL = { subclass: 'sottoclassi', ancestry: 'origini', community: 'comunità', domain: 'carte dominio', transformation: 'trasformazioni' } as const

/** Carica il PDF delle carte stampabili: testo e immagini restano solo in questo browser */
export function PrintedCardsImport({ compact, initialFile }: { compact?: boolean; initialFile?: File }) {
  const { index, cards } = usePrintedCards()
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  async function load(file: File) {
    setError('')
    setProgress({ done: 0, total: 1 })
    const written: string[] = []
    const importId = globalThis.crypto.randomUUID()
    try {
      const result = await readPrintedCards(file, async (card, image) => {
        card.imageId = `${card.deck ?? 'core'}:${importId}:${card.code}`
        const key = cardImageKey(card.code, card.imageId)
        written.push(key)
        await saveCardImage(card.code, image, card.imageId)
      }, setProgress)
      if (result.cards.length === 0) throw new Error('Nessuna carta riconosciuta nel PDF.')
      const lang = guessLang(result.cards.map((c) => c.text).join(' '))
      if (!(await confirmFileLang(lang, { pdf: true, keeps: t('nomi e testi delle carte resteranno come stampati, e le immagini si abbinano solo alle voci con lo stesso nome.') }))) {
        await Promise.all(written.map((key) => deleteBlob(key).catch(() => undefined)))
        return
      }
      await savePrintedCardsIndex(result)
    } catch (e) {
      await Promise.all(written.map((key) => deleteBlob(key).catch(() => undefined)))
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setProgress(null)
    }
  }

  // file arrivato dall'import unico o trascinato: si carica una volta sola
  const started = useRef(false)
  useEffect(() => {
    if (!initialFile || started.current) return
    started.current = true
    void load(initialFile)
  })

  const counts = (Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[])
    .map((k) => [k, cards.filter((c) => c.kind === k).length] as const)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} ${KIND_LABEL[k]}`)
    .join(', ')

  return (
    <div className="stack tight">
      {index ? (
        <small>
          Carte caricate da <b>{index.fileName}</b>: {counts}.
        </small>
      ) : (
        !compact && <small className="muted">Carica il PDF «Carte Stampabili» dell’edizione italiana per vedere le carte dei personaggi e leggerne i privilegi.</small>
      )}
      <div className="row tight">
        <button className="small" disabled={!!progress} onClick={() => fileRef.current?.click()}>
          {index ? t('Ricarica il PDF delle carte…') : t('Carica il PDF delle carte stampabili…')}
        </button>
        <input
          ref={fileRef}
          type="file"
          aria-label={t('PDF delle carte stampabili base o Hope & Fear')}
          accept="application/pdf,.pdf"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void load(f)
          }}
        />
        {index && !progress && (
          <button className="small ghost" onClick={async () => (await confirmDialog({ title: 'Cancellare le carte stampabili da questo browser?', confirmLabel: 'Cancella', danger: true })) && void clearPrintedCards()}>
            Cancella le carte
          </button>
        )}
      </div>
      {progress && (
        <small className="muted">
          Lettura della pagina {progress.done} di {progress.total}…
        </small>
      )}
      {error && <p className="callout danger" role="alert">{error}</p>}
      {!compact && <small className="muted">Manuale base e Hope & Fear convivono: ricaricare un PDF aggiorna soltanto il suo mazzo. Se la lettura fallisce, le carte precedenti restano. Testo e immagini rimangono locali e non entrano nei backup.</small>}
    </div>
  )
}
