import { useEffect, useState } from 'react'
import { hasOpenLayer } from './ui/layers.ts'
import { CooperationDialog } from './CooperationDialog.tsx'
import { DamageRoller } from './dice/DamageRoller.tsx'
import { DualityRoller } from './dice/DualityRoller.tsx'
import { FateRoller } from './dice/FateRoller.tsx'
import { GmRoller } from './dice/GmRoller.tsx'
import { Icon } from './ui/Icon.tsx'
import { t } from '../i18n/i18n.ts'

type Mode = 'pc' | 'gm' | 'damage' | 'fate'

export function DicePanel({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('pc')
  const [cooperation, setCooperation] = useState(false)
  useEffect(() => {
    // con una finestra aperta sopra il pannello, Esc chiude prima quella
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !hasOpenLayer() && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" aria-label={t('Tiro di dadi')}>
        <div className="row between">
          <h2>{t('Tiri di dado')}</h2>
          <button className="ghost" onClick={onClose} aria-label={t('Chiudi')}>
            <Icon name="close" />
          </button>
        </div>
        <div className="row tight">
          <button className={mode === 'pc' ? 'active' : ''} onClick={() => setMode('pc')}>
            {t('Dualità (PG)')}
          </button>
          <button className={mode === 'gm' ? 'active' : ''} onClick={() => setMode('gm')}>
            {t('d20 (GM)')}
          </button>
          <button className={mode === 'damage' ? 'active' : ''} onClick={() => setMode('damage')}>
            {t('Danni')}
          </button>
          <button className={mode === 'fate' ? 'active' : ''} onClick={() => setMode('fate')} title={t('Tiro del fato: un solo dado, senza Speranza né Paura (manuale p. 170)')}>
            {t('Fato')}
          </button>
        </div>
        <button onClick={() => setCooperation(true)}>{t('Aiuto · Gruppo · Combinato…')}</button>
        {mode === 'pc' && <DualityRoller />}
        {mode === 'gm' && <GmRoller />}
        {mode === 'damage' && <DamageRoller />}
        {mode === 'fate' && <FateRoller />}
      </aside>
      {cooperation && <CooperationDialog onClose={() => setCooperation(false)} />}
    </>
  )
}
