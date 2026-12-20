import { useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { dreadStrikeUsed, resolveDreadStrike, type DreadStrikeContext } from '../../rules/dreadStrike.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export default function DreadStrikeDialog({ context, rollStamp, onClose }: { context: DreadStrikeContext; rollStamp: number; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), combat = useStore((s) => s.combat), fear = useStore((s) => s.fear)
  const owner = pcs.find((p) => p.id === context.actorId), targets = combat && combat.id === context.combatId ? combat.adversaries : []
  const [stamp] = useState(rollCommandStamp), [done, setDone] = useState(false), [problem, setProblem] = useState('')
  const [targetId, setTargetId] = useState(() => targets.find((a) => a.id === context.initialTargetId && owner && !dreadStrikeUsed(owner, context.id, a.id))?.id ?? targets.find((a) => owner && !dreadStrikeUsed(owner, context.id, a.id))?.id ?? '')
  const [dealtHp, setDealtHp] = useState(false), [confirmed, setConfirmed] = useState(false)
  return <Modal title={t('Colpo Crudele · conseguenza dopo i PF')} onClose={onClose}>
    {done ? <div className="stack"><p role="status">{t('Spesa 1 Speranza; Paura del GM ridotta di 1. Danni e PF non sono stati applicati di nuovo.')}</p><p>{t('Se lo stesso attacco ha inflitto PF a un altro bersaglio, puoi riaprire il comando e confermarlo separatamente.')}</p><button onClick={onClose}>{t('Chiudi')}</button></div> : <div className="stack">
      <p>{t('{n} · Speranza {n2} · Paura del GM {fear}. Danno già tirato: {damage}', { n: owner?.name ?? 'Personaggio assente', n2: owner?.hope ?? 0, fear, damage: context.damage })}.</p>
      <p>{t('Conferma i PF effettivamente subiti al tavolo: non basta aver tirato il danno. Il bersaglio può essere appena stato sconfitto. Questo comando non segna PF; bersagli esterni allo scontro restano gestiti al tavolo.')}</p>
      <label className="field">{t('Bersaglio di Colpo Crudele')}<select aria-label={t('Bersaglio di Colpo Crudele')} value={targetId} onChange={(e) => { setTargetId(e.target.value); setDealtHp(false); setConfirmed(false); setProblem('') }}><option value="">{t('Scegli…')}</option>{targets.map((a) => <option key={a.id} value={a.id} disabled={!!owner && dreadStrikeUsed(owner, context.id, a.id)}>{a.label}{a.defeated ? t(' · sconfitto') : ''}{owner && dreadStrikeUsed(owner, context.id, a.id) ? t(' · già risolto') : ''}</option>)}</select></label>
      <label><input type="checkbox" checked={dealtHp} onChange={(e) => { setDealtHp(e.target.checked); setProblem('') }} />{t('Il bersaglio ha subito almeno un PF da questo mio attacco')}</label>
      <label><input type="checkbox" checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setProblem('') }} />{t('Confermo momento e costo non ancora risolti per questo bersaglio')}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!targetId || !confirmed || !dealtHp} onClick={() => {
        if (done) return
        const changed = rollCommandProblem(stamp)
        if (changed) return setProblem(changed)
        const s = useStore.getState()
        if (s.lastRoll?.ts !== rollStamp) return setProblem(t('Questo non è più l’ultimo attacco: nessun costo applicato.'))
        const out = resolveDreadStrike(s.pcs, pcsInPlay(s.pcs, s.campaign), s.combat, s.fear, context, { targetId, confirmed, dealtHp })
        if (!out.pcs || out.fear === undefined) return setProblem(out.problem ?? t('Capacità non disponibile.'))
        useStore.setState({ pcs: out.pcs, fear: out.fear })
        s.addLog('note', t('Il GM risolve Colpo Crudele dopo PF confermati: 1 Speranza spesa e 1 Paura rimossa, senza ripetere attacco o danni.'))
        setDone(true)
      }}>{t('Spendi 1 Speranza e riduci la Paura di 1')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </div>}
  </Modal>
}
