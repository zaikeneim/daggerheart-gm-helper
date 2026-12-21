import { useState } from 'react'
import type { CampaignHistoryEntry, HistoryAttachment } from '../../types.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { getBlob, putBlob, deleteBlob } from '../../storage/blobStore.ts'
import { requestPersistOnce } from '../../storage/storageInfo.ts'
import { useBlobUrl } from '../../storage/useBlobUrl.ts'
import { confirmDialog } from '../ui/dialogStore.ts'
import { historyCommandProblem, historyCommandStamp } from '../../store/historyCommandGuard.ts'
import { historyAttachments } from '../../rules/campaignHistory.ts'
import { t } from '../../i18n/i18n.ts'

const RASTER = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
/** Abbastanza per mappe e documenti di una sessione senza gonfiare il backup completo */
const MAX_ATTACHMENTS = 12

/** I file diversi dalle immagini si scaricano come dati grezzi: un HTML o SVG non gira mai nell'origine dell'app. */
async function downloadRaw(file: HistoryAttachment) {
  const blob = await getBlob(file.blobKey)
  if (!blob) return
  const url = URL.createObjectURL(new Blob([blob], { type: 'application/octet-stream' }))
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  // il browser legge il file dopo il clic: revocare subito darebbe un download vuoto
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function Attachment({ file, onRemove, onShare }: { file: HistoryAttachment; onRemove: () => void; onShare: () => void }) {
  const { url, missing, mime, size } = useBlobUrl(file.blobKey)
  const raster = RASTER.includes(mime ?? '')
  return <li className="stack tight">
    <div className="row tight">
      {url && raster ? <a href={url} download={file.name}>{file.name}</a> : <span>{file.name}</span>}
      {url && !raster && <button type="button" className="small ghost" onClick={() => void downloadRaw(file)}>{t('Scarica')}</button>}
      {size !== null && <small>{t('{toFixed} kB', { toFixed: (size / 1024).toFixed(1) })}</small>}
      {url && raster && <button type="button" className="small" onClick={onShare}>{t('Mostra immagine ai giocatori')}</button>}
      <button type="button" className="small ghost" onClick={onRemove} aria-label={t('Rimuovi allegato {name}', { name: file.name })}>{t('Rimuovi')}</button>
    </div>
    {missing && <small role="status">{t('File assente. Ripristina il backup completo che lo contiene.')}</small>}
    {url && raster && <details><summary>{t('Anteprima privata')}</summary><img src={url} alt={file.name} style={{ maxWidth: '100%', maxHeight: 280 }} /></details>}
  </li>
}

/** Ogni file resta privato; proiettare crea una copia handout indipendente. */
export function HistoryAttachments({ entry }: { entry: CampaignHistoryEntry }) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const upload = async (file: File | undefined) => {
    if (!file) return
    if (file.size > 20 * 1024 * 1024) return setProblem(t('Il file supera 20 MB.'))
    if (historyAttachments(useStore.getState().campaign.history.find((item) => item.id === entry.id)).length >= MAX_ATTACHMENTS) return setProblem(t('Al massimo {MAX_ATTACHMENTS} allegati per voce.', { MAX_ATTACHMENTS }))
    const campaignId = useStore.getState().activeCampaignId
    const expected = historyCommandStamp()
    const key = `history:${uid('attachment')}`
    setBusy(true); setProblem('')
    try {
      await putBlob(key, file)
      const state = useStore.getState()
      const current = state.campaign.history.find((item) => item.id === entry.id)
      const changed = historyCommandProblem(expected)
      if (changed || state.activeCampaignId !== campaignId || !current) {
        await deleteBlob(key)
        throw new Error(changed ?? t('La campagna o la voce è cambiata. Riapri lo storico.'))
      }
      state.updateCampaignHistoryEntry(entry.id, { attachments: [...historyAttachments(current), {
        id: uid('attachment'), blobKey: key, name: file.name, mime: file.type, size: file.size,
      }] })
      void requestPersistOnce()
    } catch (error) { setProblem(error instanceof Error ? error.message : t('File non salvato.')) }
    finally { setBusy(false) }
  }

  const share = async (file: HistoryAttachment) => {
    const campaignId = useStore.getState().activeCampaignId
    const expected = historyCommandStamp()
    if (!await confirmDialog({ title: t('Mostrare questa immagine ai giocatori?'), message: file.name, confirmLabel: t('Mostra immagine') })) return
    const key = `handout:${uid('history')}`
    setBusy(true); setProblem('')
    try {
      const blob = await getBlob(file.blobKey)
      if (!blob || !RASTER.includes(blob.type)) throw new Error(t('Immagine assente o formato non supportato.'))
      await putBlob(key, blob)
      const state = useStore.getState()
      const changed = historyCommandProblem(expected)
      if (changed || state.activeCampaignId !== campaignId || !historyAttachments(state.campaign.history.find((e) => e.id === entry.id)).some((a) => a.blobKey === file.blobKey)) {
        await deleteBlob(key)
        throw new Error(changed ?? t('La campagna o l’allegato è cambiato. Riapri lo storico.'))
      }
      // come setHandoutImage: la copia nuova prende il posto della precedente, che non resta orfana
      const previous = state.playerScreen.handoutKey
      state.setPlayerScreen({ handoutKey: key, image: 'handout' })
      if (previous && previous !== key) await deleteBlob(previous).catch(() => undefined)
    } catch (error) { setProblem(error instanceof Error ? error.message : t('Immagine non condivisa.')) }
    finally { setBusy(false) }
  }

  return <details className="stack tight">
    <summary>{t('Allegati privati ({count})', { count: historyAttachments(entry).length })}</summary>
    <small className="muted">{t('File e mappe rimangono su questo browser. Il backup completo include i file; il backup semplice conserva i riferimenti. Ogni immagine richiede una condivisione esplicita.')}</small>
    {problem && <p role="alert">{problem}</p>}
    <label>{t('Aggiungi allegato (massimo 20 MB)')}{' '}<input type="file" disabled={busy} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} /></label>
    <ul className="stack">{historyAttachments(entry).map((file) => <Attachment key={file.id} file={file} onShare={() => { if (!busy) void share(file) }} onRemove={() => {
      if (busy) return
      const changed = historyCommandProblem(historyCommandStamp())
      if (changed) return setProblem(changed)
      const state = useStore.getState()
      const current = state.campaign.history.find((item) => item.id === entry.id)
      if (current) state.updateCampaignHistoryEntry(entry.id, { attachments: historyAttachments(current).filter((item) => item.id !== file.id) })
    }} />)}</ul>
    {busy && <small role="status">{t('Salvataggio del file…')}</small>}
  </details>
}
