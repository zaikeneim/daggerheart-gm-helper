import { useMemo } from 'react'
import { PAD_SIZE } from '../../audio/atmosphere.ts'
import { playEffect } from '../../audio/engine.ts'
import { useStore } from '../../store/useStore.ts'

/** Griglia degli effetti: un clic, un suono; si sovrappongono */
export function EffectsPad() {
  const tracks = useStore((s) => s.audioTracks)
  const effects = useMemo(() => tracks.filter((t) => t.kind === 'effect' && t.pad).slice(0, PAD_SIZE), [tracks])
  if (!effects.length) return <small className="muted">Nessun effetto nella griglia: in Biblioteca segna «Nella griglia» sugli effetti che vuoi a portata di mano.</small>
  return (
    <div className="effects-pad" role="group" aria-label="Effetti">
      {effects.map((t) => (
        <button key={t.id} onClick={() => void playEffect(t.id)} title={`Suona «${t.name}»`}>
          {t.name}
        </button>
      ))}
    </div>
  )
}
