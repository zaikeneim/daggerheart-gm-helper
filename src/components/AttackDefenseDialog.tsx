import { useState } from 'react'
import { Modal } from './common.tsx'
import { availableAttackDefenses, type AttackDefenseContext, type AttackDefenseRequest } from '../rules/attackDefenses.ts'
import { painfulStress } from '../rules/armorProperties.ts'
import { useStore } from '../store/useStore.ts'
import { rollCommandProblem, rollCommandStamp } from '../store/rollCommandGuard.ts'
import { t } from '../i18n/i18n.ts'

export function AttackDefenseDialog({ context, onUse, onClose }: { context: AttackDefenseContext; onUse: (request: AttackDefenseRequest) => string | null; onClose: () => void }) {
  const [stamp] = useState(rollCommandStamp)
  const pcs = useStore((s) => s.pcs), combat = useStore((s) => s.combat)
  const choices = availableAttackDefenses(pcs, context).filter((c) => !combat?.resolvedEventIds?.includes(`defense:${context.id}:${c.ownerId}:${c.kind}`))
  const [key, setKey] = useState(choices[0] ? `${choices[0].ownerId}:${choices[0].kind}` : '')
  const [value, setValue] = useState<number | ''>(''), [table, setTable] = useState(''), [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState('')
  const choice = choices.find((c) => `${c.ownerId}:${c.kind}` === key)
  return <Modal title={t('Reazioni al tiro dell’avversario')} onClose={onClose} wide>
    <p className="muted">{t('Risolvile prima di applicare il danno al destinatario. Un rilancio del Mago riguarda il tiro condiviso: non è disponibile dopo una prima applicazione. Nessun nuovo Riflettori o evento di tiro azione.')}</p>
    {choices.length ? <div className="stack"><label>{t('Capacità reattiva')}<select value={key} onChange={(e) => { setKey(e.target.value); setConfirmed(false); setValue(''); setTable(''); setProblem('') }}>{choices.map((c) => <option key={`${c.ownerId}:${c.kind}`} value={`${c.ownerId}:${c.kind}`}>{pcs.find((p) => p.id === c.ownerId)?.name} · {c.name}</option>)}</select></label>
    {choice && <><p>{choice.hint}</p><small>{t('Costo: {n} Speranza, {n2} Stress', { n: choice.costs.hope ?? 0, n2: (choice.costs.stress ?? 0) + painfulStress(pcs.find((p) => p.id === choice.ownerId) ?? { armor: null }, choice.costs.armor ?? 0) })}{choice.costs.focus ? t(', {focus} Focus', { focus: choice.costs.focus }) : ''}{choice.costs.armor ? t(', {armor} Casella Armatura', { armor: choice.costs.armor }) : ''}{' '}{t('del personaggio selezionato.')}</small>
      {(choice.kind === 'nature-shield' || choice.kind === 'vigilant') && <label>D6 {t('{name} · vuoto per tirare nell’app', { name: choice.name })}<input aria-label={t('D6 {name} · vuoto per tirare nell’app', { name: choice.name })} type="number" min={1} max={6} value={value} onChange={(e) => setValue(e.target.value ? +e.target.value : '')} /></label>}
      {choice.kind === 'timeslowing' && <label>{t('D4 Fermatempo · vuoto per tirare nell’app')}<input aria-label={t('D4 Fermatempo · vuoto per tirare nell’app')} type="number" min={1} max={4} value={value} onChange={(e) => setValue(e.target.value ? +e.target.value : '')} /></label>}
      {(choice.kind === 'beast-elusive' || choice.kind === 'core-incoming') && <label>D4 {t('{name} · vuoto per tirare nell’app', { name: choice.name })}<input type="number" min={1} max={4} value={value} onChange={(e) => setValue(e.target.value ? +e.target.value : '')} /></label>}
      {choice.kind === 'core-riposte' && <label>{t('Danno dell’arma al tavolo · vuoto per tirare nell’app')}<input type="number" min={0} step={1} aria-label={t('Danno Botta e Risposta')} value={value} onChange={(e) => setValue(e.target.value ? +e.target.value : '')} /></label>}
      {choice.kind === 'hf-parry' && <label>{t('Dadi dell’arma per Parata · vuoto per tirare nell’app')}<input aria-label={t('Dadi Parata')} value={table} onChange={(e) => setTable(e.target.value)} placeholder={t('Risultati separati da spazi')} /></label>}
      {choice.kind === 'liminal-veil' && <label>{t('Gettoni di Velo da spendere')}<input type="number" min={1} step={1} value={value} onChange={(e) => setValue(e.target.value ? +e.target.value : '')} /></label>}
      {choice.kind === 'wizard-attack' && <label>{t('Dadi attacco del rilancio · vuoto per tirare nell’app')}<input value={table} onChange={(e) => setTable(e.target.value)} placeholder={context.advantage === 0 ? t('Un d{attackSides}', { attackSides: context.attackSides }) : t('Due d{attackSides}', { attackSides: context.attackSides })} /></label>}
      {context.roll.crit && ['nature-shield', 'vigilant', 'martial-guard', 'timeslowing', 'liminal-veil'].includes(choice.kind) && <small className="warn">{t('Il critico naturale resta un colpo anche dopo la reazione.')}</small>}
      <label className="row"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo colpo, portata e descrizione della reazione')}</label>
      <button className="primary" disabled={!confirmed} onClick={() => { const changed = rollCommandProblem(stamp); if (changed) return setProblem(changed); const error = onUse({ ownerId: choice.ownerId, kind: choice.kind, confirmed, ...(value !== '' ? { value } : {}), ...(table.trim() ? { tableAttack: table.trim().split(/[,;\s]+/).map(Number) } : {}) }); if (error) setProblem(error); else onClose() }}>{t('Paga e risolvi la reazione')}</button>
    </>}</div> : <p>{t('Nessuna capacità disponibile per questo risultato o già tutte confermate.')}</p>}
    {problem && <p role="alert">{problem}</p>}
  </Modal>
}
