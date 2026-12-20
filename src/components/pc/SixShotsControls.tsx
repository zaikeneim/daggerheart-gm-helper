import { useState } from 'react'
import { initializeSixShots, reloadSixShots, sixShotsAvailable, sixShotsStatus } from '../../rules/sixShots.ts'
import { useStore } from '../../store/useStore.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { notifyUndoable } from '../ui/undoActions.ts'
import { t } from '../../i18n/i18n.ts'

export function SixShotsControls({ pcId, weaponId, allowSetup = false }: { pcId: string; weaponId: string; allowSetup?: boolean }) {
  const pc = useStore((s) => s.pcs.find((p) => p.id === pcId)), campaign = useStore((s) => s.campaign)
  const [current, setCurrent] = useState(6), [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState('')
  if (!pc || !sixShotsAvailable(campaign)) return null
  const status = sixShotsStatus(pc, campaign, weaponId)
  if (!allowSetup && !status.resource && !status.problem) return null
  if (allowSetup && !status.resource && !status.problem && (pc.primaryWeapon?.id !== weaponId || pc.primaryWeapon.burden !== 1)) return null
  function apply(reload: boolean) {
    const changed = rollCommandProblem(rollCommandStamp())
    if (changed) return setProblem(changed)
    const s = useStore.getState(), fresh = s.pcs.find((p) => p.id === pcId)
    if (!fresh) return setProblem(t('PG non più disponibile.'))
    if (!reload && !confirmed) return setProblem(t('Conferma che questa arma possieda Sei Colpi.'))
    const result = reload ? reloadSixShots(fresh, s.campaign, weaponId) : initializeSixShots(fresh, s.campaign, weaponId, current)
    if (!result.pc) return setProblem(result.problem ?? t('Sei Colpi non disponibile.'))
    useStore.setState({ pcs: s.pcs.map((p) => p.id === pcId ? result.pc! : p) })
    s.addLog('note', result.note!); setProblem('')
    notifyUndoable(reload ? t('Sei Colpi: ricarica e Stress aggiornati.') : t('Sei Colpi: Munizioni registrate.'))
  }
  return <section className="stack tight" aria-label={t('Sei Colpi')}>
    {status.problem ? <p role="alert">{status.problem}</p> : status.resource ? <>
      <b>{t('Sei Colpi · {current}/6 Munizioni', { current: status.resource.current })}</b>
      <button className="small" disabled={status.resource.current === 6} onClick={() => apply(true)}>{t('Ricarica Sei Colpi · 1 Stress')}</button>
      <small>{t('Ogni nuovo attacco registrato con questa arma spende una Munizione, anche se manca. Rilanciare il danno non spende altri gettoni. Ricaricare recupera tutti i gettoni spesi; i riposi non li ripristinano.')}</small>
    </> : allowSetup && <details><summary>{t('Gestisci Sei Colpi per questa arma…')}</summary><div className="stack tight">
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo che questa arma primaria a una mano possieda Sei Colpi')}</label>
      <label className="field">{t('Munizioni attuali')}<input type="number" min={0} max={6} value={current} onChange={(e) => setCurrent(Number(e.target.value))} /></label>
      <button className="small" disabled={!confirmed} onClick={() => apply(false)}>{t('Registra Munizioni di Sei Colpi')}</button>
      <small>{t('Un Revolver nuovo parte da 6 gettoni. Per un’arma già usata indica quelli rimasti; nessun altro dato dell’arma cambia.')}</small>
    </div></details>}
    {problem && <p role="alert">{problem}</p>}
  </section>
}
