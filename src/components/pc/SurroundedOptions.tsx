import { useState } from 'react'
import type { Combat } from '../../types.ts'
import type { DualityResult } from '../../rules/dice.ts'
import type { Resistance } from '../../rules/damage.ts'
import { NO_SURROUNDED, type SurroundedPlan, type SurroundedSelection } from '../../rules/surrounded.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export function SurroundedOptions({ combat, value, onChange, problem }: { combat: Combat | null; value: SurroundedSelection; onChange: (value: SurroundedSelection) => void; problem?: string }) {
  return <fieldset className="stack tight"><legend>{t('Circondato · Juggernaut')}</legend>
    <label><input type="checkbox" checked={value.enabled} onChange={(e) => onChange({ ...NO_SURROUNDED, enabled: e.target.checked })} />{t('Usa Circondato in questo attacco')}</label>
    {value.enabled && <>
      <p>{t('Prima del tiro spendi 1 Speranza per ogni creatura aggiuntiva in Mischia. Lo stesso attacco si confronta con la Difficoltà di ciascun bersaglio; il costo resta speso anche se manchi.')}</p>
      <label>{t('Bersaglio originario di Circondato')}<select aria-label={t('Bersaglio originario di Circondato')} value={value.primaryId} onChange={(e) => onChange({ ...value, primaryId: e.target.value, targets: [], melee: false })}><option value="">{t('Scegli…')}</option>{combat?.adversaries.filter((a) => !a.defeated && a.hpMarked < a.template.hp).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
      <fieldset className="stack tight"><legend>{t('Bersagli aggiuntivi di Circondato')}</legend>{combat?.adversaries.filter((a) => !a.defeated && a.hpMarked < a.template.hp && a.id !== value.primaryId).map((a) => <label key={a.id}><input type="checkbox" checked={value.targets.includes(a.id)} onChange={(e) => onChange({ ...value, targets: e.target.checked ? [...value.targets, a.id] : value.targets.filter((id) => id !== a.id), melee: false })} />{a.label}</label>)}</fieldset>
      <label><input type="checkbox" checked={value.melee} onChange={(e) => onChange({ ...value, melee: e.target.checked })} />{t('Confermo tutti i bersagli di Circondato entro Mischia')}</label>
      <p>{t('Costo Circondato: {targetsCount} Speranza. Il danno al bersaglio originario resta da risolvere separatamente.', { targetsCount: value.targets.length })}</p>
      <small>{t('Il comando gestisce gli avversari dello scontro. Danni misti, bonus legati al singolo bersaglio e altre capacità sul colpo condiviso si risolvono al tavolo.')}</small>
      {problem && <p role="alert">{problem}</p>}
    </>}
  </fieldset>
}

export function SurroundedDamageDialog({ plan, roll, amount, onUse, onClose }: { plan: SurroundedPlan; roll: DualityResult; amount: number; onUse: (resistances: Record<string, Resistance>, stamp: string) => string | null; onClose: () => void }) {
  const [stamp] = useState(rollCommandStamp)
  const [resistances, setResistances] = useState<Record<string, Resistance>>({})
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState(''), [done, setDone] = useState(false)
  return <Modal title={t('Circondato · danno ai bersagli aggiuntivi')} onClose={onClose}>
    {done ? <p role="status">{t('Circondato risolto. Puoi annullare questa applicazione con Undo.')}</p> : <div className="stack">
      <p>{t('Tiro condiviso {total}', { total: roll.total })}{roll.crit ? t(' · critico') : ''}{t(', danno {amount}. Il bersaglio originario non riceve nuovamente danni.', { amount })}</p>
      {plan.targets.map((a) => <div key={a.id} className="stack tight"><b>{a.label}: {roll.crit || roll.total >= a.difficulty ? t('colpito') : t('mancato')}</b>{(roll.crit || roll.total >= a.difficulty) && <label>{t('Resistenza di {label}', { label: a.label })}<select aria-label={t('Resistenza di {label}', { label: a.label })} value={resistances[a.id] ?? 'none'} onChange={(e) => { setResistances({ ...resistances, [a.id]: e.target.value as Resistance }); setConfirmed(false) }}><option value="none">{t('Nessuna')}</option><option value="resistant">{t('Resistente')}</option><option value="immune">{t('Immune')}</option></select></label>}</div>)}
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo danno condiviso, resistenze e conseguenze non ancora applicate')}</label>
      {problem && <p role="alert">{problem}</p>}
      <button className="primary" disabled={!confirmed} onClick={() => { const error = onUse(resistances, stamp); if (error) setProblem(error); else setDone(true) }}>{t('Applica Circondato')}</button>
    </div>}
  </Modal>
}
