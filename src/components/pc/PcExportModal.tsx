import { useState } from 'react'
import { flushSync } from 'react-dom'
import { pcToChatText, pcToMarkdown } from '../../rules/pcMarkdown.ts'
import { buildSheetFile, cleanTableState, sheetFileName, type SheetMode } from '../../rules/pcSheet.ts'
import { useStore } from '../../store/useStore.ts'
import { copyText, downloadJson, downloadText } from '../../utils.ts'
import { Modal } from '../common.tsx'
import { notify } from '../ui/dialogStore.ts'
import { PcPrintSheet, type PrintExtras } from './PcPrintSheet.tsx'
import { loadPrintedCards } from '../../storage/printedCards.ts'
import { loadBookIndex } from '../../storage/bookIndex.ts'
import { getBlob } from '../../storage/blobStore.ts'
import type { PC } from '../../types.ts'
import { t } from '../../i18n/i18n.ts'

/** Ritratti dall'archivio locale come URL temporanei, da revocare dopo la stampa */
async function portraitUrls(pcs: PC[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const pc of pcs) {
    if (!pc.portraitKey) continue
    const blob = await getBlob(pc.portraitKey).catch(() => undefined)
    if (blob) out[pc.id] = URL.createObjectURL(blob)
  }
  return out
}

type ExportFormat = 'json' | 'markdown' | 'print' | 'chat'

const FORMATS: { id: ExportFormat; label: string; hint: string }[] = [
  { id: 'json', label: t('File di scheda (.dhpc.json)'), hint: t('Copia completa da reimportare: tracce, avanzamenti, accessibilità ed espansioni compresi.') },
  { id: 'markdown', label: t('Markdown (.md)'), hint: t('Da leggere e modificare in qualunque editor; reimportandolo tornano i campi principali (non lo stato al tavolo né gli avanzamenti).') },
  { id: 'print', label: t('Stampa o PDF'), hint: t('Scheda completa oppure solo domande e risposte di background, su tutte le pagine necessarie. Per il PDF scegli «Salva come PDF» nella finestra di stampa.') },
  { id: 'chat', label: t('Testo per la chat'), hint: t('Riassunto breve (difese, armi, Esperienze) da incollare su Discord o WhatsApp.') },
]

/** Esporta le schede scelte: file da reimportare, Markdown, stampa o testo breve */
export function PcExportModal({ initial, onClose, initialFormat = 'json', initialBackgroundOnly = false }: { initial: string[]; onClose: () => void; initialFormat?: ExportFormat; initialBackgroundOnly?: boolean }) {
  const pcs = useStore((s) => s.pcs)
  const [selected, setSelected] = useState<string[]>(initial.length ? initial : pcs.map((p) => p.id))
  const [format, setFormat] = useState<ExportFormat>(initialFormat)
  const [mode, setMode] = useState<SheetMode>('complete')
  const [clean, setClean] = useState(false)
  const [includeNotes, setIncludeNotes] = useState(true)
  const [includeBackground, setIncludeBackground] = useState(true)
  const [backgroundOnly, setBackgroundOnly] = useState(initialBackgroundOnly)
  const [cardText, setCardText] = useState(true)
  const [printing, setPrinting] = useState<PrintExtras | null>(null)
  const chosen = pcs.filter((p) => selected.includes(p.id))
  const shareable = mode === 'shareable'

  function setModeAndNotes(next: SheetMode) {
    setMode(next)
    // le note possono contenere segreti del GM: nella copia da condividere partono escluse
    setIncludeNotes(next === 'complete')
  }

  async function run() {
    const prepared = clean ? chosen.map(cleanTableState) : chosen
    if (format === 'json') {
      downloadJson(sheetFileName(chosen, mode), buildSheetFile(chosen, { mode, clean, includeNotes }))
      notify(`${chosen.length === 1 ? t('Scheda esportata') : t('{chosenCount} schede esportate', { chosenCount: chosen.length })}.`, { kind: 'success' })
    } else if (format === 'markdown') {
      const book = await loadBookIndex().catch(() => null)
      const text = prepared.map((pc) => pcToMarkdown(pc, { shareable, includeNotes, book, pcs })).join('\n')
      downloadText(sheetFileName(chosen, mode, 'md'), text, 'text/markdown;charset=utf-8')
      notify(t('Scheda in Markdown esportata.'), { kind: 'success' })
    } else if (format === 'print') {
      // carte importate e ritratti si caricano prima: la scheda deve essere completa quando si apre la stampa
      const [index, portraits, book] = await Promise.all([loadPrintedCards().catch(() => null), portraitUrls(chosen), loadBookIndex().catch(() => null)])
      flushSync(() => setPrinting({ cards: index?.cards ?? [], portraits, book, pcs }))
      await Promise.all([...document.querySelectorAll<HTMLImageElement>('.pc-print img')].map((img) => (typeof img.decode === 'function' ? img.decode() : Promise.resolve()).catch(() => undefined)))
      window.print()
      setPrinting(null)
      Object.values(portraits).forEach((url) => URL.revokeObjectURL(url))
    } else {
      const ok = await copyText(prepared.map(pcToChatText).join('\n\n'))
      notify(ok ? t('Testo copiato negli appunti.') : t('Copia non riuscita: il browser non permette l’accesso agli appunti.'), { kind: ok ? 'success' : 'error' })
    }
  }

  const toggle = (id: string) => setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
  const hint = FORMATS.find((f) => f.id === format)!.hint

  return (
    <Modal title={t('Esporta le schede')} onClose={onClose} wide>
      <div className="stack">
        <fieldset className="stack tight plain">
          <legend>{t('Personaggi')}</legend>
          <div className="row">
            {pcs.map((p) => (
              <label key={p.id}>
                <input type="checkbox" checked={selected.includes(p.id)} onChange={() => toggle(p.id)} /> {p.name}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="stack tight plain">
          <legend>{t('Formato')}</legend>
          <div className="row">
            {FORMATS.map((f) => (
              <label key={f.id}>
                <input type="radio" name="pc-export-format" checked={format === f.id} onChange={() => setFormat(f.id)} /> {f.label}
              </label>
            ))}
          </div>
          <small className="muted">{hint}</small>
        </fieldset>

        {(format === 'json' || format === 'markdown') && (
          <fieldset className="stack tight plain">
            <legend>{t('Per chi è')}</legend>
            <label>
              <input type="radio" name="pc-export-mode" checked={mode === 'complete'} onChange={() => setModeAndNotes('complete')} />{' '}{t('Copia personale, completa (altro browser, altro dispositivo)')}
            </label>
            <label>
              <input type="radio" name="pc-export-mode" checked={mode === 'shareable'} onChange={() => setModeAndNotes('shareable')} />{' '}{t('Da condividere con giocatori o altri GM')}
            </label>
            {shareable && (
              <small className="muted">{t('Senza i testi presi dal manuale (carte, armi, armature, privilegi): restano nomi e statistiche. Chi importa la scheda con il manuale caricato ritrova i testi.')}</small>
            )}
          </fieldset>
        )}

        <fieldset className="stack tight plain">
          <legend>{t('Opzioni')}</legend>
          {format === 'print' && <label>
            <input type="checkbox" checked={backgroundOnly} onChange={(e) => setBackgroundOnly(e.target.checked)} />{' '}{t('Solo domande e risposte di background')}
          </label>}
          {(format !== 'print' || !backgroundOnly) && <label>
            <input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} /> {format === 'print' ? t('Caselle vuote da compilare a matita') : t('Scheda pulita (tracce vuote, Speranza iniziale, nessuna condizione)')}
          </label>}
          {format === 'print' && !backgroundOnly && <label>
            <input type="checkbox" checked={includeBackground} onChange={(e) => setIncludeBackground(e.target.checked)} />{' '}{t('Includi domande e risposte di background')}
          </label>}
          {format !== 'chat' && (format !== 'print' || !backgroundOnly) && (
            <label>
              <input type="checkbox" checked={includeNotes} onChange={(e) => setIncludeNotes(e.target.checked)} />{' '}{t('Includi agganci e note')}{shareable ? t(' (possono contenere segreti del GM)') : ''}
            </label>
          )}
          {format === 'print' && !backgroundOnly && (
            <label>
              <input type="checkbox" checked={cardText} onChange={(e) => setCardText(e.target.checked)} />{' '}{t('Testo delle carte in dotazione')}
            </label>
          )}
        </fieldset>

        <div className="row">
          <button className="primary" disabled={chosen.length === 0} onClick={() => void run()}>
            {format === 'print' ? t('Stampa') : format === 'chat' ? t('Copia') : t('Scarica')}
          </button>
          <button className="ghost" onClick={onClose}>
            {t('Chiudi')}
          </button>
        </div>
      </div>
      {printing && <PcPrintSheet pcs={chosen} options={{ blank: clean, cardText, includeNotes, includeBackground, backgroundOnly }} extras={printing} />}
    </Modal>
  )
}
