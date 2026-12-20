import { useState } from 'react'
import type { PC } from '../../types.ts'
import { companionStressMax } from '../../rules/companion.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export function CompanionBondDialog({ pc, onClose }: { pc: PC; onClose: () => void }) {
  const [raw, setRaw] = useState('')
  const [problem, setProblem] = useState('')
  const count = pc.companion ? Math.max(0, companionStressMax(pc.companion) - pc.companion.stressMarked) : 0
  return <Modal title={t('Legame del compagno')} onClose={onClose}>
    <p>{t('Tira {count}d6. Il compagno marca tutti gli Stress liberi ed esce di scena fino al riposo. Con almeno un 6 recuperi l’ultimo PF e torni in scena; altrimenti resta da scegliere la mossa di morte.', { count })}</p>
    <label className="field">{t('Valori di Legame al tavolo (vuoto = tira nell’app)')}<input value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={t('Es. 2, 6, 3')} /></label>
    {problem && <p role="alert">{problem}</p>}
    <div className="row"><button className="primary" disabled={!count} onClick={() => {
      const values = raw.trim() ? raw.trim().split(/[,;\s]+/).map(Number) : undefined
      const result = useStore.getState().actPcClass(pc.id, { kind: 'companionBond', eventId: pc.classState?.companionBond?.id ?? '', values })
      if (result.problem) setProblem(result.problem)
      else onClose()
    }}>{t('Risolvi Legame')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
  </Modal>
}
