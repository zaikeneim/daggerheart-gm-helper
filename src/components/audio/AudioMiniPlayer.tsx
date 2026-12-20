import { useCallback, useEffect, useRef, useState } from 'react'
import { atmosphereOf } from '../../audio/atmosphere.ts'
import { playMood, toggleMute, useAudio } from '../../audio/engine.ts'
import { navigate } from '../../router.ts'
import { useStore } from '../../store/useStore.ts'
import { hasOpenLayer } from '../ui/layers.ts'
import { useDismiss } from '../ui/useDismiss.ts'
import { Icon } from '../ui/Icon.tsx'
import { NowPlaying } from './NowPlaying.tsx'
import { t } from '../../i18n/i18n.ts'

/**
 * Atmosfera dalla barra in alto: cosa suona, comandi e atmosfere a un clic. Sul telefono compare
 * solo mentre qualcosa suona (per fermarlo in fretta); altrimenti si apre dal menu «⋯».
 * Tasto «m»: silenzio con dissolvenza.
 */
export function AudioMiniPlayer() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)
  const moodId = useAudio((s) => s.moodId)
  const muted = useAudio((s) => s.muted)
  const atmosphere = useStore((s) => s.campaign.atmosphere)
  const moods = atmosphereOf({ atmosphere }).moods

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.key !== 'm' && e.key !== 'M')) return
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return
      if (hasOpenLayer() || !useAudio.getState().moodId) return
      e.preventDefault()
      toggleMute()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const label = moodId ? (muted ? t('Atmosfera in silenzio') : t('Atmosfera in corso')) : t('Atmosfera')
  return (
    <div className={`audio-mini ${moodId ? 'playing' : ''}`} ref={ref}>
      <button className={moodId ? 'active' : ''} aria-expanded={open} aria-label={label} title={t('{label}: musica, ambienti ed effetti', { label })} onClick={() => setOpen((o) => !o)}>
        <Icon name={muted ? 'mute' : 'music'} /> <span className="label">{t('Atmosfera')}</span>
      </button>
      {open && (
        <div className="audio-mini-panel stack tight" role="dialog" aria-label={t('Atmosfera')}>
          <NowPlaying />
          {moods.length > 0 && (
            <div className="audio-mini-moods" role="group" aria-label={t('Atmosfere')}>
              {moods.map((m) => (
                <button key={m.id} className={`small ${m.id === moodId ? 'active' : ''}`} aria-pressed={m.id === moodId} onClick={() => void playMood(m.id)}>
                  {m.name}
                </button>
              ))}
            </div>
          )}
          <button
            className="small ghost"
            onClick={() => {
              setOpen(false)
              navigate({ view: 'atmosphere' })
            }}
          >
            {t('Apri Atmosfera')}
          </button>
        </div>
      )}
    </div>
  )
}
