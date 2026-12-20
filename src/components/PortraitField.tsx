import { useRef, useState } from 'react'
import { useBlobUrl } from '../storage/useBlobUrl.ts'
import { savePortraitImage } from '../store/imageActions.ts'
import { useStore } from '../store/useStore.ts'
import { t } from '../i18n/i18n.ts'

/** Ritratto privato del GM; la pubblicazione richiede sempre un clic separato. */
/** Titolo e nome accessibile per chi è ritratto, nella lingua dell'app */
const HEADING = { PG: t('Ritratto del PG'), PNG: t('Ritratto del PNG'), avversario: t('Ritratto del mostro') }
const ariaLabel = (kind: keyof typeof HEADING, name: string) =>
  kind === 'PG' ? t('Ritratto PG {name}', { name }) : kind === 'PNG' ? t('Ritratto PNG {name}', { name }) : t('Ritratto avversario {name}', { name })

export function PortraitField({ kind, name, imageKey, onChange, publicName }: { kind: 'PG' | 'PNG' | 'avversario'; name: string; imageKey?: string | null; onChange: (key: string | null) => void; publicName?: string }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { url, missing } = useBlobUrl(imageKey ?? null)
  const screen = useStore((s) => s.playerScreen)
  const setPlayerScreen = useStore((s) => s.setPlayerScreen)
  const shown = !!imageKey && screen.image === 'portrait' && screen.portraitKey === imageKey

  async function upload(file?: File) {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const key = await savePortraitImage(file)
      if (shown) setPlayerScreen({ image: 'none' })
      onChange(key)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('Impossibile salvare il ritratto.'))
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <section className="portrait-field" aria-label={ariaLabel(kind, name)}>
      {url ? <img className="portrait-preview" src={url} alt={t('Ritratto di {name}', { name })} /> : <div className="portrait-placeholder" aria-hidden="true">◇</div>}
      <div className="stack tight">
        <b>{HEADING[kind]}</b>
        <small className="muted">{t('Solo sul computer del GM finché non scegli «Mostra ai giocatori».')}</small>
        <div className="row tight">
          <button className="small" disabled={busy} onClick={() => fileRef.current?.click()}>{imageKey ? t('Sostituisci immagine…') : t('Carica immagine…')}</button>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden aria-label={t('Immagine per {name}', { name })} onChange={(event) => void upload(event.target.files?.[0])} />
          {imageKey && <button className="small ghost" onClick={() => { if (shown) setPlayerScreen({ image: 'none' }); onChange(null) }}>{t('Rimuovi')}</button>}
          {imageKey && url && !missing && (shown
            ? <button className="small ghost" onClick={() => setPlayerScreen({ image: 'none' })}>{t('Nascondi ai giocatori')}</button>
            : <button className="small primary" onClick={() => setPlayerScreen({ image: 'portrait', portraitKey: imageKey, portraitName: publicName === undefined ? name : publicName.trim(), blackout: false })}>{t('Mostra ai giocatori')}</button>)}
        </div>
        {imageKey && !url && !missing && <small role="status">{t('Caricamento immagine…')}</small>}
        {missing && <small className="warn">{t('File non presente in questo browser: ricarica il ritratto o ripristina un backup completo.')}</small>}
        {error && <small role="alert" className="danger">{error}</small>}
      </div>
    </section>
  )
}
