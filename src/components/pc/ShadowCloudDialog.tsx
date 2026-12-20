import { useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import { changeShadowCloud } from '../../store/shadowCloudActions.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export default function ShadowCloudDialog({ pcId, mode, onClose }: { pcId: string; mode: 'create' | 'scope'; onClose: () => void }) {
  const pc = useStore((s) => s.pcs.find((p) => p.id === pcId)), combat = useStore((s) => s.combat)
  const roll = useStore((s) => s.lastRoll)
  const [expected] = useState(rollCommandStamp)
  const [selected, setSelected] = useState<string[]>(mode === 'scope' && pc?.shadowCloud && pc.shadowCloud.combatId === (combat?.id ?? null) ? [...pc.shadowCloud.blockedEnemyIds] : [])
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState('')
  return <Modal title={mode === 'create' ? t('Conferma Nube di Tenebra') : t('Visibilità della Nube di Tenebra')} onClose={onClose}>
    <div className="stack">
      <p>{t('Nube temporanea entro distanza Ravvicinata. Il GM conferma area e visuale. Ammantato vale soltanto verso gli avversari che non riescono a vedere attraverso la nube.')}</p>
      {mode === 'create' && <small>{t('Ultimo tiro: {n}, totale {n2}. Serve Nube di Tenebra dichiarata prima del tiro Incantesimo 15 nel pannello dadi.', { n: roll?.who ?? 'nessuno', n2: roll?.total ?? '—' })}</small>}
      <fieldset className="stack tight"><legend>{t('Avversari con visuale bloccata')}</legend>
        {combat?.adversaries.filter((enemy) => !enemy.defeated).map((enemy) => <label key={enemy.id}><input type="checkbox" checked={selected.includes(enemy.id)} onChange={() => { setSelected((ids) => ids.includes(enemy.id) ? ids.filter((id) => id !== enemy.id) : [...ids, enemy.id]); setConfirmed(false) }} />{enemy.label}</label>)}
        {!combat && <small>{t('Nessuno scontro corrente: il GM gestisce la visibilità dell’area nella narrazione.')}</small>}
      </fieldset>
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Il GM conferma l’area Ravvicinata e le visuali bloccate selezionate.')}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row between"><button onClick={onClose}>{t('Annulla')}</button><button className="primary" disabled={!confirmed} onClick={() => {
        const error = changeShadowCloud(pcId, mode, expected, { confirmed, visibilityConfirmed: confirmed, blockedEnemyIds: selected })
        if (error) setProblem(error); else onClose()
      }}>{mode === 'create' ? t('Applica la nube dal tiro riuscito') : t('Aggiorna visuali senza un nuovo tiro')}</button></div>
    </div>
  </Modal>
}
