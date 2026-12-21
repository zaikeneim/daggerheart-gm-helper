import { useEffect, useState } from 'react'
import { hasOpenLayer } from './ui/layers.ts'
import { CooperationDialog } from './CooperationDialog.tsx'
import { DamageRoller } from './dice/DamageRoller.tsx'
import { DualityRoller } from './dice/DualityRoller.tsx'
import { FateRoller } from './dice/FateRoller.tsx'
import { GmRoller } from './dice/GmRoller.tsx'
import { Icon } from './ui/Icon.tsx'
import { t } from '../i18n/i18n.ts'
import type { PcRollPreset, SavedResolution } from '../features/table/actions/types.ts'
import { ReportedRoll } from '../features/table/rolls/ReportedRoll.tsx'

type Mode = 'pc' | 'gm' | 'damage' | 'fate' | 'cooperation' | 'reported'

export function DicePanel({ onClose, embedded = false, preset, onReceipt }: { onClose: () => void; embedded?: boolean; preset?: PcRollPreset; onReceipt?: (receipt: SavedResolution) => void }) {
  const [mode, setMode] = useState<Mode>('pc')
  const [visited, setVisited] = useState<Mode[]>(['pc'])
  const [cooperation, setCooperation] = useState(false)
  useEffect(() => {
    // con una finestra aperta sopra il pannello, Esc chiude prima quella
    const onKey = (e: KeyboardEvent) => !embedded && e.key === 'Escape' && !hasOpenLayer() && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, embedded])
  const chooseMode = (next: Mode) => { setMode(next); setVisited((current) => current.includes(next) ? current : [...current, next]) }
  const mounted = (candidate: Mode) => mode === candidate || embedded && visited.includes(candidate)
  return (
    <>
      {!embedded && <div className="drawer-backdrop" onClick={onClose} />}
      <aside className={embedded ? 'stack table-dice' : 'drawer'} aria-label={t('Tiro di dadi')}>
        <div className="row between">
          <h2>{t('Tiri di dado')}</h2>
          {!embedded && <button className="ghost" onClick={onClose} aria-label={t('Chiudi')}>
            <Icon name="close" />
          </button>}
        </div>
        <div className="row tight">
          <button className={mode === 'pc' ? 'active' : ''} onClick={() => chooseMode('pc')}>
            {t('Dualità (PG)')}
          </button>
          <button className={mode === 'gm' ? 'active' : ''} onClick={() => chooseMode('gm')}>
            {t('d20 (GM)')}
          </button>
          <button className={mode === 'damage' ? 'active' : ''} onClick={() => chooseMode('damage')}>
            {t('Danni')}
          </button>
          <button className={mode === 'fate' ? 'active' : ''} onClick={() => chooseMode('fate')} title={t('Tiro del fato: un solo dado, senza Speranza né Paura (manuale p. 170)')}>
            {t('Fato')}
          </button>
        </div>
        <button onClick={() => embedded ? chooseMode('cooperation') : setCooperation(true)}>{t('Aiuto · Gruppo · Combinato…')}</button>
        {embedded && <button className="small ghost" onClick={() => chooseMode('reported')}>{t('Esito comunicato dal giocatore')}</button>}
        {mounted('pc') && <div hidden={mode !== 'pc'}><DualityRoller preset={preset} inline={embedded} onReceipt={onReceipt} /></div>}
        {mounted('gm') && <div hidden={mode !== 'gm'}><GmRoller inline={embedded} onReceipt={onReceipt} /></div>}
        {mounted('damage') && <div hidden={mode !== 'damage'}><DamageRoller inline={embedded} onReceipt={onReceipt} /></div>}
        {mounted('fate') && <div hidden={mode !== 'fate'}><FateRoller inline={embedded} onReceipt={onReceipt} /></div>}
        {embedded && visited.includes('cooperation') && <div hidden={mode !== 'cooperation'}><CooperationDialog inline onClose={() => chooseMode('pc')} /></div>}
        {embedded && visited.includes('reported') && <div hidden={mode !== 'reported'}><ReportedRoll /></div>}
      </aside>
      {cooperation && <CooperationDialog onClose={() => setCooperation(false)} />}
    </>
  )
}
