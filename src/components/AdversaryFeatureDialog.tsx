import { useState } from 'react'
import type { AdversaryInstance, AdversaryTemplate, Feature } from '../types.ts'
import { commitAdversaryAction } from '../store/adversaryActions.ts'
import { useStore } from '../store/useStore.ts'
import { evolutionFeature } from '../rules/adversaryPools.ts'
import { RANGE_IT } from '../rules/constants.ts'
import { weredragonFeatureProblem } from '../rules/weredragon.ts'
import { t } from '../i18n/i18n.ts'
import { ResolutionSurface } from '../features/table/components/ResolutionSurface.tsx'
import { rollCommandProblem, rollCommandStamp } from '../store/rollCommandGuard.ts'

export function AdversaryFeatureDialog({ inst, feature, onClose, onCommitted, inline = false }: { inst: AdversaryInstance; feature: Feature; onClose: () => void; onCommitted?: () => void; inline?: boolean }) {
  const [fear, setFear] = useState(feature.fearCost ?? 0), [stress, setStress] = useState(feature.stressCost ?? 0)
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState('')
  const [overrideReason, setOverrideReason] = useState('')
  const combat = useStore((s) => s.combat), templates = useStore((s) => s.adversaries)
  const [signature] = useState(() => JSON.stringify({ combat: useStore.getState().combat, fear: useStore.getState().fear }))
  const [poolId, setPoolId] = useState(''), [poolCost, setPoolCost] = useState(0)
  const [evolving, setEvolving] = useState(evolutionFeature(feature)), [healHp, setHealHp] = useState(0), [clearStress, setClearStress] = useState(0), [templateId, setTemplateId] = useState('')
  const [attack, setAttack] = useState<Pick<AdversaryTemplate, 'atk' | 'damage' | 'damageType' | 'range'>>({ atk: inst.template.atk, damage: inst.template.damage, damageType: inst.template.damageType, range: inst.template.range })
  const pools = combat?.pools?.filter((p) => p.memberIds.includes(inst.id)) ?? []
  const locked = weredragonFeatureProblem(inst, feature.name)
  return <ResolutionSurface inline={inline} title={t('{label} · {name}', { label: inst.label, name: feature.name })} onClose={onClose}>
    <p>{feature.text}</p><p className="muted">{t('Conferma i costi di attivazione, non le conseguenze sul bersaglio. Un’azione usa Riflettori; passiva o reazione no. Conti, effetti e danni del testo rimangono da risolvere: pagare non equivale a eseguirli automaticamente.')}</p>
    {locked && <p role="alert">{locked}</p>}
    <div className="row"><label>{t('Paura della caratteristica')}<input type="number" min={0} value={fear} onChange={(e) => setFear(+e.target.value)} /></label><label>{t('Stress di chi la usa')}<input type="number" min={0} value={stress} onChange={(e) => setStress(+e.target.value)} /></label></div>
    {!!pools.length && <div className="fields"><label className="field"><span>{t('Accumulo da spendere')}</span><select aria-label={t('Accumulo da spendere')} value={poolId} onChange={(e) => { setPoolId(e.target.value); setPoolCost(0) }}><option value="">{t('Nessuno')}</option>{pools.map((p) => <option value={p.id} key={p.id}>{p.name} · {t('{value} gettoni', { value: p.value })}</option>)}</select></label><label className="field">{t('Gettoni dell’accumulo')}<input type="number" min={0} disabled={!poolId} value={poolCost} onChange={(e) => setPoolCost(Number(e.target.value))} /></label></div>}
    <label><input type="checkbox" checked={evolving} disabled={evolutionFeature(feature)} onChange={(e) => setEvolving(e.target.checked)} />{t('Questa caratteristica innesca un’Evoluzione · massimo 1/scena')}</label>
    {evolving && <fieldset className="stack"><legend>{t('Esito dell’Evoluzione · conferma il testo della scheda')}</legend>
      {inst.evolutionUsed && <p role="alert">{t('Evoluzione già utilizzata in questa scena. Il turno GM non la ricarica.')}</p>}
      <p className="muted">{t('Nessuna interpretazione automatica del testo: indica solo i recuperi e il nuovo attacco previsti. Per un blocco diverso scegli la nuova scheda: il compendio non verrà modificato.')}</p>
      <label className="field"><span>{t('Nuova scheda dell’istanza')}</span><select aria-label={t('Nuova scheda dell’istanza')} value={templateId} onChange={(e) => { setTemplateId(e.target.value); const tpl = templates.find((a) => a.id === e.target.value) ?? inst.template; setAttack({ atk: tpl.atk, damage: tpl.damage, range: tpl.range, damageType: tpl.damageType }) }}><option value="">{t('Conserva il modello, modifica solo l’attacco')}</option>{templates.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
      <div className="fields"><label className="field">{t('PF da liberare')}<input type="number" min={0} value={healHp} onChange={(e) => setHealHp(Number(e.target.value))} /></label><label className="field">{t('Stress da liberare')}<input type="number" min={0} value={clearStress} onChange={(e) => setClearStress(Number(e.target.value))} /></label><label className="field">{t('Nuovo ATT')}<input type="number" value={attack.atk} onChange={(e) => setAttack({ ...attack, atk: Number(e.target.value) })} /></label><label className="field">{t('Nuovo danno')}<input value={attack.damage} onChange={(e) => setAttack({ ...attack, damage: e.target.value })} /></label><label className="field"><span>{t('Nuova portata')}</span><select aria-label={t('Nuova portata')} value={attack.range} onChange={(e) => setAttack({ ...attack, range: e.target.value as typeof attack.range })}>{Object.entries(RANGE_IT).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label><label className="field"><span>{t('Nuovo tipo di danno')}</span><select aria-label={t('Nuovo tipo di danno')} value={attack.damageType} onChange={(e) => setAttack({ ...attack, damageType: e.target.value })}><option value="phy">{t('Fisico')}</option><option value="mag">{t('Magico')}</option><option value="phy/mag">{t('Fisico o magico · scelta al tavolo')}</option></select></label></div>
    </fieldset>}
    {feature.kind === 'Action' && <details><summary>{t('Eccezione GM al limite di attivazione')}</summary><label>{t('Motivazione dell’eccezione')}<input value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} /></label><small>{t('Non elimina i costi e non prepara automaticamente Lento.')}</small></details>}
    <label className="row"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo momento, portata e costi della caratteristica')}</label>
    {problem && <p role="alert">{problem}</p>}
    <button className="primary" disabled={!!locked || !confirmed || (evolving && inst.evolutionUsed)} onClick={() => {
      const state = useStore.getState()
      if (inline) {
        const changed = rollCommandProblem(rollCommandStamp())
        if (changed) return setProblem(changed)
      }
      if (JSON.stringify({ combat: state.combat, fear: state.fear }) !== signature) return setProblem(t('Scontro o Paura cambiati: chiudi e riapri prima di pagare.'))
      const template = templates.find((a) => a.id === templateId)
      if (evolving && templateId && !template) return setProblem(t('Nuova scheda non più disponibile.'))
      const result = commitAdversaryAction(inst.id, { mode: feature.kind === 'Action' ? 'action' : feature.kind === 'Passive' ? 'passive' : 'reaction', fear, stress, featureName: feature.name, overrideReason, confirmed, poolId: poolId || undefined, poolCost, evolution: evolving ? { healHp, clearStress, template, attack } : undefined })
      if (result.problem) setProblem(result.problem); else (onCommitted ?? onClose)()
    }}>{t('Paga tutti i costi e registra')}</button>
  </ResolutionSurface>
}
