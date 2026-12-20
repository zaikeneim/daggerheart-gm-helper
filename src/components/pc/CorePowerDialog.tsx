import { useState } from 'react'
import { allyHopePool } from '../../rules/weredragon.ts'
import type { PC, TraitKey } from '../../types.ts'
import { availableCorePowers, powerUses, type CorePowerRequest } from '../../rules/corePowers.ts'
import { useStore } from '../../store/useStore.ts'
import { usePcsInPlay } from '../usePcsInPlay.ts'
import { Modal } from '../common.tsx'
import { TRAITS } from '../../rules/constants.ts'
import { rollDie } from '../../rules/dice.ts'
import { pcStats } from '../../rules/equipment.ts'
import { t } from '../../i18n/i18n.ts'

export function CorePowerDialog({ pc, onClose }: { pc: PC; onClose: () => void }) {
  const party = usePcsInPlay()
  const combat = useStore((s) => s.combat), campaign = useStore((s) => s.campaign)
  const powers = availableCorePowers(pc)
  const [request, setRequest] = useState<CorePowerRequest>({ powerId: powers[0]?.id ?? '', confirmed: false, targets: [] })
  const [problem, setProblem] = useState('')
  const power = powers.find((p) => p.id === request.powerId)
  const patch = (next: Partial<CorePowerRequest>) => { setRequest({ ...request, ...next }); setProblem('') }
  const candidates = party.filter((p) => !p.dead && (power?.target === 'one' || power?.includeSelf || p.id !== pc.id))
  const benefits = [{ id: 'severe', label: t('Soglia Grave +4') }, { id: 'trait', label: t('Un tratto +1') }, { id: 'proficiency', label: t('Competenza +1') }, { id: 'evasion', label: t('Evasione +2') }] as const
  return <Modal title={t('Privilegi · {name}', { name: pc.name })} onClose={onClose} wide>
    <label className="field">{t('Privilegio da usare')}<select aria-label={t('Privilegio da usare')} value={request.powerId} onChange={(e) => { setRequest({ powerId: e.target.value, confirmed: false, targets: [] }); setProblem('') }}>{powers.map((p) => <option value={p.id} key={p.id}>{p.name}{p.counter ? t(' · {powerUses} usi disponibili', { powerUses: powerUses(pc, p) }) : ''}</option>)}</select></label>
    {power && <div className="stack">
      <p className="callout">{power.hint}</p>
      <small>{t('Costi:')}{' '}{power.mode === 'transfer' ? request.value ?? 0 : power.costs?.hope ?? 0}{' '}{t('Speranza · {n} Stress', { n: power.costs?.stress ?? 0 })}{power.counter ? t(' · un utilizzo della capacità') : ''}{t('. Se una scelta non è valida, non viene speso nulla.')}</small>
      {power.mode === 'transfer' && <label className="field">{t('Speranza da trasferire')}<input aria-label={t('Speranza da trasferire')} type="number" min={1} max={pc.hope} value={request.value ?? ''} onChange={(e) => patch({ value: e.target.value ? Number(e.target.value) : undefined })} /></label>}
      {power.target === 'enemy' && <label className="field">{t('Avversario bersaglio')}<select value={request.enemyId ?? ''} onChange={(e) => patch({ enemyId: e.target.value })}><option value="">{t('Scegli…')}</option>{combat?.adversaries.filter((a) => !a.defeated).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>}
      {(power.target === 'one' || power.target === 'party') && <fieldset className="stack tight"><legend>{t('Destinatari · portata confermata al tavolo')}</legend>{candidates.map((p) => <div className="row" key={p.id}><label><input type={power.target === 'one' ? 'radio' : 'checkbox'} name="core-power-target" checked={power.includeSelf && p.id === pc.id ? true : request.targets?.includes(p.id) ?? false} disabled={power.includeSelf && p.id === pc.id} onChange={(e) => patch({ targets: power.target === 'one' ? [p.id] : e.target.checked ? [...(request.targets ?? []), p.id] : request.targets?.filter((id) => id !== p.id) })} /> {p.name}{power.includeSelf && p.id === pc.id ? t(' (sempre incluso)') : ''}</label>
        {power.mode === 'calm' && (p.id === pc.id || request.targets?.includes(p.id)) && <label>{t('Stress da rimuovere a {name}', { name: p.name })}<input aria-label={t('Stress da rimuovere a {name}', { name: p.name })} type="number" min={0} max={Math.max(0, pcStats(pc).traits.instinct)} value={request.allocation?.[p.id] ?? 0} onChange={(e) => patch({ allocation: { ...request.allocation, [p.id]: Number(e.target.value) } })} /></label>}
      </div>)}</fieldset>}
      {power.mode === 'calm' && <small>{t('Budget totale: {max} Stress; assegnati', { max: Math.max(0, pcStats(pc).traits.instinct) })}{' '}{Object.values(request.allocation ?? {}).reduce((a, b) => a + b, 0)}.</small>}
      {(power.mode === 'regenerate' || power.mode === 'protect') && <div className="row"><label className="field">{t('Valore del d4')}{power.mode === 'regenerate' ? t(' (vuoto: tira con la conferma)') : t(' per il numero di alleati')}<input aria-label={t('Valore del d4')} type="number" min={1} max={4} value={request.value ?? ''} onChange={(e) => patch({ value: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>{power.mode === 'protect' && <button className="small" onClick={() => patch({ value: rollDie(4) })}>{t('Tira d4 per i destinatari')}</button>}</div>}
      {power.mode === 'transcend' && <><fieldset><legend>{t('Due benefici diversi')}</legend>{benefits.map((b) => <label className="row" key={b.id}><input type="checkbox" checked={request.benefits?.includes(b.id) ?? false} onChange={(e) => patch({ benefits: e.target.checked ? [...(request.benefits ?? []), b.id] : request.benefits?.filter((id) => id !== b.id) })} />{b.label}</label>)}</fieldset>{request.benefits?.includes('trait') && <label className="field">{t('Tratto della Trascendenza')}<select aria-label={t('Tratto della Trascendenza')} value={request.trait ?? ''} onChange={(e) => patch({ trait: e.target.value as TraitKey })}><option value="">{t('Scegli…')}</option>{TRAITS.map((entry) => <option value={entry.key} key={entry.key}>{entry.name}</option>)}</select></label>}</>}
      {power.mode !== 'transfer' && (power.costs?.hope ?? 0) > 0 && allyHopePool(campaign, pc) > 0 && <div className="row tight"><label className="field">{t('Speranze dell’alleato potente (riserva {allyHopePool}', { allyHopePool: allyHopePool(campaign, pc) })})<input aria-label={t('Speranze dell’alleato potente')} type="number" min={0} max={Math.min(power.costs?.hope ?? 0, allyHopePool(campaign, pc))} value={request.allyHope ?? 0} onChange={(e) => patch({ allyHope: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })} /></label>{!!request.allyHope && <label><input type="checkbox" checked={!!request.allyFar} onChange={(e) => patch({ allyFar: e.target.checked })} />{t('Il PG è entro Lontana dall’alleato')}</label>}</div>}
      <label><input type="checkbox" checked={request.confirmed} onChange={(e) => patch({ confirmed: e.target.checked })} />{t('Confermo momento, portata e presupposti narrativi del privilegio')}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!request.confirmed || powerUses(pc, power) < 1} onClick={() => { const result = useStore.getState().actPcClass(pc.id, { kind: 'corePower', request }); if (result.problem) setProblem(result.problem); else onClose() }}>{t('Applica privilegio e costi')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </div>}
  </Modal>
}
