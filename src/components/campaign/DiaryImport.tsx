import { useEffect, useId, useRef, useState } from 'react'
import { Modal } from '../common.tsx'
import { DIARY_ACCEPT, readDiaryFile, splitDiary } from '../../import/diaryImport.ts'
import { guessLang } from '../../import/vocab.ts'
import { confirmFileLang } from '../fileLanguage.ts'
import { t } from '../../i18n/i18n.ts'
import { historyAttachments } from '../../rules/campaignHistory.ts'
import { putBlob } from '../../storage/blobStore.ts'
import { historyCommandProblem, historyCommandStamp } from '../../store/historyCommandGuard.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { notify } from '../ui/dialogStore.ts'

interface Draft { include: boolean; session: number; title: string; text: string }
type Field = 'gmNotes' | 'playerRecap'
const MAX_ATTACHMENTS = 12

/** Diario delle sessioni da Word, PDF, testo o Markdown: una voce per ogni «Sessione N», tutto modificabile prima. */
export function DiaryImport({ onClose, onImported, initialFile }: { onClose: () => void; onImported?: (ids: string[]) => void; initialFile?: File }) {
  const history = useStore((s) => s.campaign.history ?? [])
  const currentSession = useStore((s) => s.session)
  const inputId = useId()
  const [file, setFile] = useState<File | null>(null), [drafts, setDrafts] = useState<Draft[]>([])
  const [field, setField] = useState<Field>('gmNotes'), [mode, setMode] = useState<'new' | 'existing'>('new'), [targetId, setTargetId] = useState(history[0]?.id ?? '')
  const [keepFile, setKeepFile] = useState(true), [busy, setBusy] = useState(false), [problem, setProblem] = useState('')
  const [stamp, setStamp] = useState(historyCommandStamp)

  async function read(selected: File) {
    setProblem(''); setDrafts([]); setFile(selected); setBusy(true)
    try {
      const text = await readDiaryFile(selected)
      if (!(await confirmFileLang(guessLang(text), { pdf: /\.pdf$/i.test(selected.name), keeps: t('il testo del diario resterà come scritto.') }))) { setFile(null); return }
      const sections = splitDiary(text, selected.name)
      let next = currentSession
      setDrafts(sections.map((s) => { const session = s.session ?? next; next = Math.max(next, session) + 1; return { include: true, session, title: s.title, text: s.text } }))
      setStamp(historyCommandStamp())
    } catch (error) {
      setFile(null); setProblem(error instanceof Error ? error.message : 'Documento non leggibile.')
    } finally { setBusy(false) }
  }
  // file arrivato dall'import unico o trascinato: si legge una sola volta all'apertura
  const started = useRef(false)
  useEffect(() => {
    if (!initialFile || started.current) return
    started.current = true
    void read(initialFile)
  })

  const chosen = drafts.filter((d) => d.include && (d.text.trim() || d.title.trim()))
  const edit = (i: number, patch: Partial<Draft>) => setDrafts(drafts.map((d, n) => n === i ? { ...d, ...patch } : d))

  async function importDiary() {
    if (!file || !chosen.length) return
    const changed = historyCommandProblem(stamp)
    if (changed) return setProblem(changed)
    if (chosen.some((d) => !Number.isSafeInteger(d.session) || d.session < 1)) return setProblem('Ogni voce deve avere un numero di sessione valido.')
    const target = mode === 'existing' ? history.find((h) => h.id === targetId) : undefined
    if (mode === 'existing' && !target) return setProblem('Scegli la voce dello storico a cui aggiungere il testo.')
    if (keepFile && target && historyAttachments(target).length >= MAX_ATTACHMENTS) return setProblem(`La voce ha già ${MAX_ATTACHMENTS} allegati: togli la conservazione del file o liberane uno.`)
    setBusy(true); setProblem('')
    try {
      // il file originale resta come allegato privato della prima voce interessata
      const attachmentKey = keepFile ? `history:${uid('attachment')}` : ''
      if (attachmentKey) await putBlob(attachmentKey, file)
      const state = useStore.getState(), again = historyCommandProblem(stamp)
      if (again) throw new Error(again)
      const attachment = attachmentKey ? [{ id: uid('attachment'), blobKey: attachmentKey, name: file.name, mime: file.type, size: file.size }] : []
      let ids: string[]
      if (target) {
        const current = state.campaign.history.find((h) => h.id === target.id)!
        const added = chosen.map((d) => chosen.length > 1 ? `## ${d.title}\n\n${d.text}` : d.text).join('\n\n')
        state.updateCampaignHistoryEntry(target.id, { [field]: [current[field].trim(), added].filter(Boolean).join('\n\n'), ...(attachment.length ? { attachments: [...historyAttachments(current), ...attachment] } : {}) })
        ids = [target.id]
      } else {
        ids = chosen.map((d, i) => state.addCampaignHistoryEntry({ session: d.session, title: d.title.trim() || `Sessione ${d.session}`, playerRecap: field === 'playerRecap' ? d.text : '', gmNotes: field === 'gmNotes' ? d.text : '', tags: ['importato'], ...(i === 0 && attachment.length ? { attachments: attachment } : {}) }))
      }
      state.addLog('note', `Diario importato da ${file.name}: ${target ? `testo aggiunto a «${target.title}»` : `${ids.length} ${ids.length === 1 ? 'voce' : 'voci'} nello storico`}${attachment.length ? '; file originale allegato' : ''}`)
      notify(target ? 'Testo aggiunto alla voce dello storico.' : `${ids.length} ${ids.length === 1 ? 'voce importata' : 'voci importate'} nello storico.`, { kind: 'success' })
      onImported?.(ids)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Import non riuscito.')
    } finally { setBusy(false) }
  }

  return <Modal title="Importa il diario delle sessioni" onClose={onClose} wide>
    <div className="stack">
      <p className="muted">Word (.docx), PDF, testo (.txt) o Markdown (.md). I titoli «Sessione 3», «## Sessione 4 — Il faro» o «Seduta n. 5» dividono il documento in più voci; senza titoli diventa una voce sola. Tutto resta privato finché non proietti un recap.</p>
      <label htmlFor={inputId}>Documento del diario</label>
      <input id={inputId} type="file" accept={DIARY_ACCEPT} disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f) }} />
      {busy && <p role="status">Lettura del documento…</p>}
      {drafts.length > 0 && <>
        <div className="row">
          <label>Dove va il testo<select aria-label="Dove va il testo" value={field} onChange={(e) => setField(e.target.value as Field)}><option value="gmNotes">Note private del GM</option><option value="playerRecap">Recap per i giocatori</option></select></label>
          <label>Destinazione<select aria-label="Destinazione del diario" value={mode} onChange={(e) => setMode(e.target.value as 'new' | 'existing')}><option value="new">Nuove voci nello storico</option><option value="existing" disabled={!history.length}>Aggiungi a una voce esistente</option></select></label>
          {mode === 'existing' && <label>Voce dello storico<select aria-label="Voce dello storico" value={targetId} onChange={(e) => setTargetId(e.target.value)}>{history.map((h) => <option key={h.id} value={h.id}>Sessione {h.session}: {h.title}</option>)}</select></label>}
        </div>
        <label><input type="checkbox" checked={keepFile} onChange={(e) => setKeepFile(e.target.checked)} />Conserva il file originale come allegato privato</label>
        <fieldset className="stack tight"><legend>{drafts.length === 1 ? 'Voce trovata' : `${drafts.length} voci trovate`} · {chosen.length} da importare</legend>
          {drafts.map((d, i) => <div className="callout stack tight" key={i}>
            <div className="row tight">
              <label><input type="checkbox" checked={d.include} onChange={(e) => edit(i, { include: e.target.checked })} aria-label={`Importa voce ${i + 1}`} />Importa</label>
              {mode === 'new' && <label>Sessione<input aria-label={`Sessione della voce ${i + 1}`} type="number" min={1} value={d.session} onChange={(e) => edit(i, { session: Math.trunc(Number(e.target.value)) })} style={{ width: '5rem' }} /></label>}
              <label style={{ flex: 1 }}>Titolo<input aria-label={`Titolo della voce ${i + 1}`} value={d.title} onChange={(e) => edit(i, { title: e.target.value })} /></label>
            </div>
            <textarea aria-label={`Testo della voce ${i + 1}`} rows={4} value={d.text} onChange={(e) => edit(i, { text: e.target.value })} />
          </div>)}
        </fieldset>
      </>}
      {problem && <p role="alert">{problem}</p>}
      <div className="row tight">
        <button type="button" className="ghost" onClick={onClose} disabled={busy}>Annulla</button>
        <button type="button" className="primary" disabled={busy || !chosen.length} onClick={() => void importDiary()}>{mode === 'existing' ? 'Aggiungi alla voce' : `Importa ${chosen.length} ${chosen.length === 1 ? 'voce' : 'voci'}`}</button>
      </div>
    </div>
  </Modal>
}
