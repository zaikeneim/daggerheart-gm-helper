import { useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import { pcCommandProblem, pcCommandStamp } from '../../store/pcCommandGuard.ts'
import { hfOf, patronDieSides } from '../../rules/hopeFear.ts'
import { resolvePatronRecovery } from '../../rules/patronRecovery.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export default function PatronRecoveryDialog({ ownerId, onClose }: { ownerId: string; onClose: () => void }) {
  const owner = useStore((s) => s.pcs).find((p) => p.id === ownerId)
  const [stamp] = useState(pcCommandStamp), [favor, setFavor] = useState(1), [physical, setPhysical] = useState('')
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState('')
  const [report, setReport] = useState<{ rolls: number[]; healed: number } | null>(null)
  if (!owner) return <Modal title={t('Abbraccio non disponibile')} onClose={onClose}><p>{t('Il personaggio non è più fra i PG.')}</p></Modal>
  return <Modal title={t('Abbraccio del Senzamorte · {name}', { name: owner.name })} onClose={onClose} wide>
    {report ? <><p role="status">{t('Dadi: [{join}]. Liberati {healed} PF. Spesi {favor} Favori e l’uso per riposo, senza Speranza o Paura del tiro azione.', { join: report.rolls.join(', '), healed: report.healed, favor })}</p><button onClick={onClose}>{t('Chiudi')}</button></> : <div className="stack">
      <p>{t('Un Favore per Dado del Patrono d{patronDieSides}; ciascun risultato da 4 in su libera un PF, fino a quelli segnati. Un solo uso per riposo, anche se i dadi non curano.', { patronDieSides: patronDieSides(owner) })}</p>
      <p className="muted">{t('Favore disponibile: {favor}. PF segnati: {hpMarked}. Il dado passa a d8 al livello 5, anche in multiclasse. Non è una mossa di riposo e non risveglia o resuscita il personaggio.', { favor: hfOf(owner).favor, hpMarked: owner.hpMarked })}</p>
      <label className="field">{t('Favori da spendere')}<input aria-label={t('Favori da spendere')} type="number" min={1} max={Math.min(200, hfOf(owner).favor)} value={favor} onChange={(e) => { setFavor(Number(e.target.value)); setProblem('') }} /></label>
      <label className="field">{t('Dadi del Patrono al tavolo')}<textarea aria-label={t('Dadi del Patrono al tavolo')} rows={2} value={physical} onChange={(e) => { setPhysical(e.target.value); setProblem('') }} placeholder={t('3 4 6 · vuoto per tirare nell’app')} /></label>
      <small className="muted">{t('Massimo tecnico: 200 dadi per conferma. Oltre questo limite risolvi al tavolo; la riserva non ha un massimo di gioco imposto dall’app. Aprire o annullare non spende nulla.')}</small>
      <label><input type="checkbox" checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setProblem('') }} />{t('Confermo presupposti, costo e uso per riposo')}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!confirmed} onClick={() => {
        const changed = pcCommandProblem(stamp)
        if (changed) return setProblem(changed)
        const s = useStore.getState(), pc = s.pcs.find((p) => p.id === ownerId)
        if (!pc) return setProblem(t('Personaggio non più disponibile.'))
        const r = resolvePatronRecovery(pc, { confirmed, favor, values: physical.trim() ? physical.trim().split(/[\s,;]+/).map(Number) : undefined })
        if (!r.pc) return setProblem(r.problem!)
        useStore.setState({ pcs: s.pcs.map((p) => p.id === ownerId ? r.pc! : p) })
        s.addLog('note', t('Il GM risolve un recupero di PF con risorsa e ricarica proprie.'))
        setReport({ rolls: r.rolls!, healed: r.healed! })
      }}>{t('Conferma recupero e costo')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </div>}
  </Modal>
}
