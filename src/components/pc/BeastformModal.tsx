import { useMemo, useState } from 'react'
import { availableForms, buildActiveBeastform, choiceProblem, enterCost, EVOLVED_RULES, formLine, HYBRID_RULES } from '../../rules/beastform.ts'
import { TRAITS } from '../../rules/constants.ts'
import { useStore } from '../../store/useStore.ts'
import type { Beastform, PC, TraitKey } from '../../types.ts'
import { Modal } from '../common.tsx'
import { traitLabel } from '../../i18n/labels.ts'
import { t } from '../../i18n/i18n.ts'

/** Dettagli di una forma: esempi, valori, vantaggi, privilegi */
export function FormDetails({ form }: { form: Beastform }) {
  return (
    <div className="stack tight beastform-details">
      {form.examples && <small className="muted">{form.examples}</small>}
      {formLine(form) && <small>{formLine(form)}</small>}
      {form.advantages.length > 0 && (
        <small>
          <b>{t('Vantaggio:')}</b> {form.advantages.join(', ')}
        </small>
      )}
      {form.features.map((f) => (
        <small key={f.name} className="beastform-feature">
          <b>{f.name}:</b> {f.text}
        </small>
      ))}
    </div>
  )
}

/** Il Druido entra in Forma Bestiale: forma del suo rango o inferiore, costo in Stress o con Evoluzione */
export function BeastformModal({ pc, onClose }: { pc: PC; onClose: () => void }) {
  const all = useStore((s) => s.beastforms)
  const { updatePc } = useStore.getState()
  const [paymentProblem, setPaymentProblem] = useState('')
  const forms = useMemo(() => availableForms(all, pc), [all, pc])
  const [formId, setFormId] = useState(forms.find((f) => f.kind === 'standard')?.id ?? '')
  const [baseId, setBaseId] = useState('')
  const [partIds, setPartIds] = useState<string[]>([])
  const [advantages, setAdvantages] = useState<string[]>([])
  const [features, setFeatures] = useState<string[]>([])
  const [evolution, setEvolution] = useState<TraitKey | ''>('')

  const form = forms.find((f) => f.id === formId)
  const standard = all.filter((f) => f.kind === 'standard')
  const evolvedRules = form?.kind === 'evolved' ? EVOLVED_RULES[form.tier as 3 | 4] : undefined
  const hybridRules = form?.kind === 'hybrid' ? HYBRID_RULES[form.tier as 3 | 4] : undefined
  const parts = partIds.map((id) => all.find((f) => f.id === id)).filter((f): f is Beastform => !!f)
  const choice = form ? { form, base: all.find((f) => f.id === baseId), parts, advantages, features, ...(evolution ? { evolution } : {}) } : null
  const problem = choice ? choiceProblem(choice) : t('Scegli una forma.')
  const cost = form ? enterCost({ form, ...(evolution ? { evolution } : {}) }) : { stress: 0, hope: 0 }
  const freeStress = pc.stressMax - pc.stressMarked
  const costProblem = cost.hope > pc.hope ? t('Speranza insufficiente per Evoluzione.') : cost.stress > freeStress ? t('Stress insufficiente: servono caselle libere per questo costo.') : null

  const toggle = (list: string[], set: (v: string[]) => void, value: string, max: number) =>
    set(list.includes(value) ? list.filter((x) => x !== value) : list.length < max ? [...list, value] : list)

  const transform = () => {
    if (!choice || problem || costProblem) return
    const fresh = useStore.getState().pcs.find((p) => p.id === pc.id)
    if (!fresh || fresh.beastform || (choice.evolution && fresh.classId !== 'druid')) return
    const active = buildActiveBeastform(choice)
    const error = useStore.getState().usePcAbility(pc.id, { name: t('entra in Forma Bestiale: {name}{evolution}', { name: active.name, evolution: evolution ? t(' (Evoluzione, {traitLabel} +1)', { traitLabel: traitLabel(evolution) }) : '' }), costs: cost })
    if (error) return setPaymentProblem(error)
    updatePc(pc.id, { beastform: active })
    onClose()
  }

  if (!all.length)
    return (
      <Modal title={t('Forma Bestiale — {name}', { name: pc.name })} onClose={onClose}>
        <p>{t('Nessuna forma nel compendio. Importa il manuale da Compendio → «Importa dal PDF del manuale»: le Forme Bestiali del Druido restano solo in questo browser.')}</p>
      </Modal>
    )

  return (
    <Modal title={t('Forma Bestiale — {name}', { name: pc.name })} onClose={onClose} wide>
      <div className="grid cols-2">
        <div className="stack tight">
          <small className="muted">{t('Forme di rango {max} o inferiore.', { max: Math.max(...forms.map((f) => f.tier), 1) })}</small>
          <div className="beastform-list" role="radiogroup" aria-label={t('Forme')}>
            {forms.map((f) => (
              <label key={f.id} className={f.id === formId ? 'active' : ''}>
                <input
                  type="radio"
                  name="beastform"
                  checked={f.id === formId}
                  onChange={() => {
                    setFormId(f.id)
                    setBaseId('')
                    setPartIds([])
                    setAdvantages([])
                    setFeatures([])
                  }}
                />{' '}
                <span className="tag">R{f.tier}</span> {f.name}
              </label>
            ))}
          </div>
        </div>
        <div className="stack tight">
          {form && (
            <>
              <h4 style={{ margin: 0 }}>{form.name}</h4>
              <FormDetails form={form} />
            </>
          )}
          {evolvedRules && (
            <label className="field">
              <span>{t('Forma da potenziare (rango {join}', { join: evolvedRules.fromTiers.join(' o ') })})</span>
              <select value={baseId} onChange={(e) => setBaseId(e.target.value)}>
                <option value="">{t('Scegli…')}</option>
                {standard
                  .filter((f) => evolvedRules.fromTiers.includes(f.tier))
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {hybridRules && (
            <div className="stack tight">
              <small>
                {t('Unisci {forms} forme di rango 1–{maxTier}, poi scegli {advantages} vantaggi e {features} privilegi. Costa {extraStress} Stress in più.', { forms: hybridRules.forms, maxTier: hybridRules.maxTier, advantages: hybridRules.advantages, features: hybridRules.features, extraStress: hybridRules.extraStress })}
              </small>
              <div className="chip-grid" role="group" aria-label={t('Forme da unire')}>
                {standard
                  .filter((f) => f.tier <= hybridRules.maxTier)
                  .map((f) => (
                    <label key={f.id}>
                      <input type="checkbox" checked={partIds.includes(f.id)} onChange={() => toggle(partIds, setPartIds, f.id, hybridRules.forms)} /> {f.name}
                    </label>
                  ))}
              </div>
              {parts.length > 0 && (
                <>
                  <small className="muted">
                    {t('Vantaggi ({advantagesCount}', { advantagesCount: advantages.length })}/{hybridRules.advantages})
                  </small>
                  <div className="chip-grid" role="group" aria-label={t('Vantaggi')}>
                    {[...new Set(parts.flatMap((p) => p.advantages))].map((a) => (
                      <label key={a}>
                        <input type="checkbox" checked={advantages.includes(a)} onChange={() => toggle(advantages, setAdvantages, a, hybridRules.advantages)} /> {a}
                      </label>
                    ))}
                  </div>
                  <small className="muted">
                    {t('Privilegi ({featuresCount}', { featuresCount: features.length })}/{hybridRules.features})
                  </small>
                  <div className="chip-grid" role="group" aria-label={t('Privilegi')}>
                    {[...new Set(parts.flatMap((p) => p.features.map((f) => f.name)))].map((n) => (
                      <label key={n}>
                        <input type="checkbox" checked={features.includes(n)} onChange={() => toggle(features, setFeatures, n, hybridRules.features)} /> {n}
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          <label className="field">
            <span>{t('Costo')}</span>
            <select value={evolution} onChange={(e) => setEvolution(e.target.value as TraitKey | '')}>
              <option value="">{t('Segna {n} Stress', { n: 1 + (hybridRules?.extraStress ?? 0) })}</option>
              {pc.classId === 'druid' && TRAITS.map((traitDef) => (
                <option key={traitDef.key} value={traitDef.key}>
                  {t('Evoluzione: 3 Speranza, {name}', { name: traitLabel(traitDef.key) })} +1{hybridRules ? t(' (+{extraStress} Stress)', { extraStress: hybridRules.extraStress }) : ''}
                </option>
              ))}
            </select>
          </label>
          {paymentProblem && <small role="alert">{paymentProblem}</small>}
          {(problem || costProblem) && <small className="muted">{problem ?? costProblem}</small>}
          <div className="row">
            <button className="primary" disabled={!!problem || !!costProblem} onClick={transform}>
              {t('Trasformati')}
            </button>
            <button className="ghost" onClick={onClose}>
              {t('Annulla')}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
