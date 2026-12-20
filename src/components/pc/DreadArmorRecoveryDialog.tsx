import { useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { recoverDreadArmor, type DreadRecoveryContext } from '../../rules/dreadRecovery.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export default function DreadArmorRecoveryDialog({ context, rollStamp, onClose }: { context: DreadRecoveryContext; rollStamp: number; onClose: () => void }) {
  const owner = useStore((s) => s.pcs).find((p) => p.id === context.actorId)
  const [stamp] = useState(rollCommandStamp), [confirmed, setConfirmed] = useState(false), [done, setDone] = useState(false), [problem, setProblem] = useState('')
  return <Modal title={t('Carni Innaturali · recupero Armatura')} onClose={onClose}>
    {done ? <div className="stack"><p role="status">{t('Recuperata 1 Casella Armatura, spese 2 Speranze. Il tiro, la Paura e le altre conseguenze non sono stati ripetuti.')}</p><button onClick={onClose}>{t('Chiudi')}</button></div> : <div className="stack">
      <p>{t('{n}: Speranza disponibile {n2}, Armatura segnata {n3}', { n: owner?.name ?? 'Personaggio assente', n2: owner?.hope ?? 0, n3: owner?.armorMarked ?? 0 })}.</p>
      <p>{t('Il costo recupera una casella dopo questo tiro con Paura, anche se era una reazione. Non annulla danni già subiti e non modifica lo Stress o le soglie. Carta in dotazione e automatismo attivo richiesti.')}</p>
      <label><input type="checkbox" checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setProblem('') }} />{t('Confermo il tiro con Paura e il recupero non ancora applicato')}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!confirmed} onClick={() => {
        if (done) return
        const changed = rollCommandProblem(stamp)
        if (changed) return setProblem(changed)
        const s = useStore.getState()
        if (s.lastRoll?.ts !== rollStamp) return setProblem(t('Questo non è più l’ultimo tiro: nessun costo applicato.'))
        const r = recoverDreadArmor(s.pcs, pcsInPlay(s.pcs, s.campaign), context, confirmed)
        if (!r.pcs) return setProblem(r.problem ?? t('Recupero non disponibile.'))
        useStore.setState({ pcs: r.pcs })
        s.addLog('note', t('Il GM risolve il recupero Armatura di Carni Innaturali: costo proprio, nessun nuovo evento di tiro.'))
        setDone(true)
      }}>{t('Spendi 2 Speranze e recupera 1 Armatura')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </div>}
  </Modal>
}
