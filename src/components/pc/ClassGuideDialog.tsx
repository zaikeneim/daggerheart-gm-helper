import { useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { START_ITEMS, START_POTIONS } from '../../data/classGuides.ts'
import { classGuide, guideDefaults, planClassGuide, type GuideChoices, type GuideStep } from '../../rules/classGuide.ts'
import { classInfo } from '../../rules/classes.ts'
import { TRAITS } from '../../rules/constants.ts'
import { useStore } from '../../store/useStore.ts'
import type { PC } from '../../types.ts'
import { signed } from '../../utils.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'
import { classLabel, traitLabel } from '../../i18n/labels.ts'

const SOURCE_LABEL: Record<GuideStep['source'], string> = { manual: t('dal manuale importato'), guide: t('dalla guida'), kept: t('nessuna modifica') }

/** Apre la guida di classe della scheda ufficiale; assente per le classi della casa */
export function ClassGuideButton({ pc }: { pc: PC }) {
  const [open, setOpen] = useState(false)
  if (!classGuide(pc.classId)) return null
  return (
    <>
      <button className="small" onClick={() => setOpen(true)}>
        {t('Guida di classe…')}
      </button>
      {open && <ClassGuideDialog pc={pc} onClose={() => setOpen(false)} />}
    </>
  )
}

export function ClassGuideDialog({ pc, onClose }: { pc: PC; onClose: () => void }) {
  const lib = useStore(useShallow((s) => ({ weapons: s.weapons, armors: s.armors, loot: s.loot })))
  const [choices, setChoices] = useState<GuideChoices>(() => guideDefaults(pc))
  const [problem, setProblem] = useState('')
  const guide = classGuide(pc.classId)
  const plan = useMemo(() => planClassGuide(pc, lib, choices), [pc, lib, choices])
  if (!guide) return null
  const cls = classInfo(pc.classId)
  const toggle = (key: 'traits' | 'equipment' | 'inventory') => (e: { target: { checked: boolean } }) => setChoices({ ...choices, [key]: e.target.checked })
  const gear = [guide.primary?.name, guide.secondary?.name, guide.armor.name].filter(Boolean).join(', ')
  const nothing = Object.keys(plan.patch).length === 0

  function apply() {
    // il piano si ricalcola al momento della conferma, sullo stato corrente della scheda
    const current = useStore.getState().pcs.find((p) => p.id === pc.id)
    if (!current) return onClose()
    const final = planClassGuide(current, lib, choices)
    const issue = final.problem ?? useStore.getState().updatePc(pc.id, final.patch)
    if (issue) return setProblem(issue)
    useStore.getState().addLog('note', t('{name}: guida di classe {name2} applicata ({v})', { name: pc.name, name2: classLabel(pc.classId, cls.name), v: final.steps.filter((s) => s.source !== 'kept').map((s) => s.label).join(', ') }))
    onClose()
  }

  return (
    <Modal title={t('Guida di classe · {name}', { name: classLabel(pc.classId, cls.name) })} onClose={onClose}>
      <div className="stack">
        <p>{t('I consigli stampati sul retro della scheda ufficiale. Scegli che cosa applicare: le armi già impugnate vanno nello zaino e l’armatura indossata in deposito.')}</p>
        {pc.level > 1 && <small className="callout warn">{t('La guida è pensata per la creazione al livello 1: {name} è di livello {level}', { name: pc.name, level: pc.level })}.</small>}
        {guide.note && <small className="callout warn">{guide.note}</small>}
        <label>
          <input type="checkbox" checked={choices.traits} onChange={toggle('traits')} />
          {t('Tratti consigliati: {join}', { join: TRAITS.map((traitDef) => `${traitLabel(traitDef.key)} ${signed(guide.traits[traitDef.key])}`).join(', ') })}
        </label>
        <label>
          <input type="checkbox" checked={choices.equipment} onChange={toggle('equipment')} />
          {t('Armi e armatura: {gear}', { gear })}
          {!guide.primary && t(' (nessuna arma: si combatte a mani nude)')}
        </label>
        {choices.equipment && lib.weapons.length === 0 && <small className="muted">{t('Manuale non importato: armi e armatura entrano con i soli numeri della guida. Importando il manuale arrivano anche testo e proprietà complete.')}</small>}
        <label>
          <input type="checkbox" checked={choices.inventory} onChange={toggle('inventory')} />
          {t('Inventario iniziale: {join}, una pozione e un oggetto di classe', { join: START_ITEMS.join(', ') })}
        </label>
        {choices.inventory && (
          <div className="fields">
            <label className="field">
              <span>{t('Pozione')}</span>
              <select aria-label={t('Pozione iniziale')} value={choices.potion} onChange={(e) => setChoices({ ...choices, potion: Number(e.target.value) })}>
                {START_POTIONS.map(([name], i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t('Oggetto di classe')}</span>
              <select aria-label={t('Oggetto di classe')} value={choices.classItem} onChange={(e) => setChoices({ ...choices, classItem: Number(e.target.value) })}>
                {guide.classItems.map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <h4>{t('Che cosa cambia')}</h4>
        {plan.problem ? (
          <p role="alert">{plan.problem}</p>
        ) : plan.steps.length === 0 ? (
          <small className="muted">{t('Nessuna parte scelta.')}</small>
        ) : (
          <ul aria-label={t('Modifiche della guida')}>
            {plan.steps.map((s) => (
              <li key={s.label}>
                {s.label} <small className="muted">· {SOURCE_LABEL[s.source]}</small>
              </li>
            ))}
          </ul>
        )}
        {problem && <p role="alert">{problem}</p>}
        <div className="row tight">
          <button className="primary" disabled={!!plan.problem || nothing} onClick={apply}>
            {t('Applica la guida')}
          </button>
          <button onClick={onClose}>{t('Annulla')}</button>
        </div>
      </div>
    </Modal>
  )
}
