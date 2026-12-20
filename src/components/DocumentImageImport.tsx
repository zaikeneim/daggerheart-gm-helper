import { useEffect, useRef, useState } from 'react'
import { extractDocumentImages, type DocumentImage } from '../import/documentImages.ts'
import { Modal } from './common.tsx'

export function DocumentImageImport({ onImport, label = 'Importa da PDF o Word…' }: { onImport: (image: Blob) => Promise<void> | void; label?: string }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [images, setImages] = useState<DocumentImage[]>([])
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function clearImages() {
    setImages([])
  }

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError('')
    clearImages()
    try {
      setImages(await extractDocumentImages(file, (p) => setProgress(`${p.label} (${p.done}/${p.total})…`)))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setProgress('')
      setBusy(false)
    }
  }

  async function selectImage(image: DocumentImage) {
    setBusy(true)
    try {
      await onImport(image.blob)
      clearImages()
      setOpen(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="small" onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <Modal title="Importa un'immagine dal documento" onClose={() => { clearImages(); setOpen(false) }} wide>
          <div className="stack">
            <div className="row between">
              <small className="muted">Dal Word estraiamo le immagini incorporate; dal PDF convertiamo ogni pagina in PNG. Scegli poi quella da usare.</small>
              <button className="primary" disabled={busy} onClick={() => fileRef.current?.click()}>Scegli PDF o Word…</button>
              <input ref={fileRef} type="file" accept=".pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={(e) => void pick(e.target.files?.[0])} />
            </div>
            {busy && <small>{progress || 'Estrazione in corso…'}</small>}
            {error && <div className="callout fear">{error}</div>}
            {images.length > 0 && <div className="grid cols-2">{images.map((image) => <ImageChoice image={image} busy={busy} onUse={selectImage} key={image.id} />)}</div>}
          </div>
        </Modal>
      )}
    </>
  )
}

function ImageChoice({ image, busy, onUse }: { image: DocumentImage; busy: boolean; onUse: (image: DocumentImage) => Promise<void> }) {
  const [url] = useState(() => URL.createObjectURL(image.blob))
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return <article className="card stack tight"><img src={url} alt={image.name} style={{ maxHeight: 240, objectFit: 'contain' }} /><div className="row between"><small>{image.name}</small><button className="small primary" disabled={busy} onClick={() => void onUse(image)}>Usa questa</button></div></article>
}
