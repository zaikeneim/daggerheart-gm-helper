import { useState } from 'react'
import type { ClassId, PC, TraitKey } from '../../types.ts'
import { domainLabel } from '../../rules/constants.ts'
import { allClassIds, classInfo, customClassOf, isClassId } from '../../rules/classes.ts'
import { multiclassDomains, multiclassProblems, newMulticlassChoice, subclassSpellcast, type MulticlassChoice } from '../../rules/classAccess.ts'
import { useStore } from '../../store/useStore.ts'
import { usePrintedCards } from '../../storage/printedCards.ts'
import { subclassCards } from '../../rules/heritage.ts'
import { subclassFeatures } from '../../rules/classFeatures.ts'
import { useBookIndex } from '../../storage/useBookIndex.ts'
import { PrintedCardImage, TextCard } from '../cards/CardFace.tsx'
import { Modal } from '../common.tsx'
import { classLabel, subclassLabel, traitLabel } from '../../i18n/labels.ts'
import { t } from '../../i18n/i18n.ts'

/** Il nome della sottoclasse non sostituisce la sua carta: usa il PDF locale se presente. */
export function SecondaryFoundation({ pc }: { pc: PC }) {
  const { cards } = usePrintedCards()
  const book = useBookIndex()
  const multi = pc.multiclass
  if (!multi) return null
  const card = subclassCards(cards, multi.subclass).find((s) => s.stage === 'foundation')
  const custom = customClassOf(multi.classId)?.subclasses.find((s) => s.name === multi.subclass)
  // la multiclasse dà solo il privilegio base della seconda sottoclasse
  const text = card ? null : subclassFeatures(multi.classId, multi.subclass, { book: book ?? null })
  const features = text?.stages.foundation ?? []
  return <div className="card-gallery">
    {card ? <PrintedCardImage code={card.code} imageId={card.imageId} alt={t('{subclass}: Privilegio base multiclasse', { subclass: subclassLabel(multi.subclass) })} caption={t('Multiclasse · Privilegio base')} /> : <TextCard kind="Multiclasse · Privilegio base" title={multi.subclass} subtitle={multi.spellcastTrait ? t('Tratto: {traitLabel}', { traitLabel: traitLabel(multi.spellcastTrait) }) : undefined} description={features.length ? undefined : custom?.text} features={features} caption={custom ? t('Classe della casa') : features.length ? t('Multiclasse · dal manuale importato') : t('Testo disponibile importando il manuale o le carte stampabili')} />}
  </div>
}

export function MulticlassFields({ pc, value, onChange }: { pc: PC; value?: MulticlassChoice; onChange: (value: MulticlassChoice | undefined) => void }) {
  const custom = useStore((s) => s.customClasses)
  const hideHopeFear = useStore((s) => !!s.settings.hideHopeFear)
  const secondary = value ? subclassSpellcast(value.classId, value.subclass ?? '') : ''
  const traits = [...new Set([pc.multiclass?.originalSpellcastTrait ?? pc.spellcastTrait, secondary].filter((traitKey): traitKey is TraitKey => !!traitKey))]
  return <div className="fields" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', alignItems: 'end' }}>
    <label className="field">{t('Seconda classe')}<select value={value?.classId ?? ''} onChange={(e) => onChange(e.target.value ? newMulticlassChoice(pc, e.target.value as ClassId) : undefined)}>
      <option value="">{t('Scegli…')}</option>
      {allClassIds(custom).filter((id) => id !== pc.classId && (!hideHopeFear || !classInfo(id).expansion) && multiclassDomains(pc, id).length).map((id) => <option key={id} value={id}>{classLabel(id, classInfo(id).name)}</option>)}
    </select></label>
    {value && <>
      <label className="field">{t('Dominio aggiuntivo')}<select value={value.domain} onChange={(e) => onChange({ ...value, domain: e.target.value })}>
        <option value="">{t('Scegli…')}</option>{multiclassDomains(pc, value.classId).map((d) => <option key={d} value={d}>{domainLabel(d)}</option>)}
      </select></label>
      <label className="field">{t('Sottoclasse base aggiuntiva')}<select value={value.subclass ?? ''} onChange={(e) => onChange({ ...value, subclass: e.target.value, spellcastTrait: pc.spellcastTrait || subclassSpellcast(value.classId, e.target.value) })}>
        <option value="">{t('Scegli…')}</option>{classInfo(value.classId).subclasses.map((s) => <option key={s} value={s}>{subclassLabel(s)}</option>)}
      </select></label>
      {!!traits.length && <label className="field">{t('Tratto Incantesimo preferito')}<select value={value.spellcastTrait || traits[0]} onChange={(e) => onChange({ ...value, spellcastTrait: e.target.value as TraitKey })}>{traits.map((traitKey) => <option key={traitKey} value={traitKey}>{traitLabel(traitKey)}</option>)}</select></label>}
    </>}
  </div>
}

export function MulticlassPanel({ pc }: { pc: PC }) {
  const [open, setOpen] = useState(false)
  return <section className="panel stack" aria-label={t('Multiclasse')}>
    <div className="row between"><h3>{t('Multiclasse')}</h3><button className="small" disabled={pc.level < 5} onClick={() => setOpen(true)}>{pc.multiclass ? t('Correggi multiclasse') : pc.multiclassDomain ? t('Completa multiclasse') : t('Registra multiclasse manualmente')}</button></div>
    {pc.multiclass ? <>
      <p>{classLabel(pc.multiclass.classId, classInfo(pc.multiclass.classId).name)} · {t('{subclass} · Privilegio base', { subclass: subclassLabel(pc.multiclass.subclass) })}</p>
      <small>{t('{domainLabel}: carte fino al livello {ceil}. Privilegi di classe al livello intero. Evasione e PF base restano quelli della classe primaria.', { domainLabel: domainLabel(pc.multiclassDomain), ceil: Math.ceil(pc.level / 2) })}</small>
      <SecondaryFoundation pc={pc} />
    </> : <small className="muted">{pc.multiclassDomain ? t('Il dominio precedente è conservato. Mancano classe e carta base: sceglile esplicitamente, senza aggiungere nuovi avanzamenti.') : t('Disponibile dal livello 5, scegliendo l’avanzamento doppio. La registrazione manuale serve a completare schede preesistenti.')}</small>}
    {open && <MulticlassEditor pc={pc} onClose={() => setOpen(false)} />}
  </section>
}

function MulticlassEditor({ pc, onClose }: { pc: PC; onClose: () => void }) {
  const recorded = pc.advancements?.find((a) => a.id === 'multiclass')?.note
  const legacyClass = recorded && isClassId(recorded) ? recorded : undefined
  const initial = pc.multiclass ? { ...pc.multiclass, domain: pc.multiclassDomain, spellcastTrait: pc.spellcastTrait } : legacyClass ? { ...newMulticlassChoice(pc, legacyClass), domain: pc.multiclassDomain } : undefined
  const [value, setValue] = useState<MulticlassChoice | undefined>(initial)
  const problems = multiclassProblems(pc, value)
  return <Modal title={t('Registra la multiclasse')} onClose={onClose} wide>
    <p>{t('Correzione manuale: non spende avanzamenti né modifica il livello. Verifica che l’opzione multiclasse sia già stata presa e che non sia stata ottenuta la maestria della sottoclasse.')}</p>
    <MulticlassFields pc={pc} value={value} onChange={setValue} />
    {problems.map((p) => <small key={p}>{p}</small>)}
    <div className="row"><button className="primary" disabled={problems.length > 0} onClick={() => {
      if (!value || problems.length) return
      const s = useStore.getState(), p = s.pcs.find((x) => x.id === pc.id)
      if (!p || multiclassProblems(p, value).length) return
      const secondary = subclassSpellcast(value.classId, value.subclass!)
      s.updatePc(p.id, { multiclass: { classId: value.classId, subclass: value.subclass!, spellcastTrait: secondary, ...(p.multiclass?.originalSpellcastTrait || p.spellcastTrait ? { originalSpellcastTrait: p.multiclass?.originalSpellcastTrait ?? p.spellcastTrait } : {}) }, multiclassDomain: value.domain, spellcastTrait: value.spellcastTrait || p.spellcastTrait || secondary })
      s.addLog('note', t('{name}: dati multiclasse verificati ({name2}, {subclass})', { name: p.name, name2: classLabel(value.classId, classInfo(value.classId).name), subclass: subclassLabel(value.subclass ?? '') }))
      onClose()
    }}>{t('Salva multiclasse')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
  </Modal>
}
