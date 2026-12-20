import { useMemo, useState } from 'react'
import { customClassProblems, newCustomClass } from '../rules/classes.ts'
import { CLASS_IDS, CLASSES, DOMAINS, domainLabel, TRAITS } from '../rules/constants.ts'
import { useStore } from '../store/useStore.ts'
import type { ClassFeatureText, CustomClass, TraitKey } from '../types.ts'
import { Empty, Field, Modal, NumberField } from './common.tsx'
import { confirmDialog, notify } from './ui/dialogStore.ts'
import { HomebrewLab } from './HomebrewLab.tsx'
import { EMPTY_HOMEBREW } from '../rules/homebrew.ts'
import { SUBCLASS_STAGES, SUBCLASS_STAGE_LABEL } from '../rules/leveling.ts'
import { Icon } from './ui/Icon.tsx'
import { traitLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'

/** Un privilegio: nome e testo, con il pulsante per toglierlo */
function FeatureFields({ value, onChange, onRemove, label }: { value: ClassFeatureText; onChange: (v: ClassFeatureText) => void; onRemove?: () => void; label: string }) {
  const change = (feature: ClassFeatureText) => onChange({ ...feature, id: feature.id ?? `feature-${globalThis.crypto.randomUUID()}` })
  return (
    <div className="stack tight custom-feature">
      <div className="row tight">
        <input className="grow" value={value.name} onChange={(e) => change({ ...value, name: e.target.value })} placeholder={t('Nome')} aria-label={t('Nome: {label}', { label })} />
        {onRemove && (
          <button className="small ghost" onClick={onRemove} aria-label={t('Togli: {label}', { label })}>
            <Icon name="close" />
          </button>
        )}
      </div>
      <textarea rows={3} value={value.text} onChange={(e) => change({ ...value, text: e.target.value })} placeholder={t('Cosa fa')} aria-label={t('Testo: {label}', { label })} />
      <details><summary>{t('Costi e ricarica · {label}', { label })}</summary><div className="fields">{(['hope', 'stress', 'armor'] as const).map((key) => <label className="field" key={key}>{key === 'hope' ? t('Speranza') : key === 'stress' ? t('Stress') : t('Armatura')}<input aria-label={t('{label}: costo {key}', { label, key })} type="number" min={0} max={12} value={value.costs?.[key] ?? 0} onChange={(e) => change({ ...value, costs: { ...value.costs, [key]: Number(e.target.value) } })} /></label>)}<label className="field">{t('Utilizzi (vuoto = illimitati)')}<input aria-label={t('{label}: utilizzi', { label })} type="number" min={1} max={100} value={value.uses ?? ''} onChange={(e) => change({ ...value, uses: e.target.value ? Number(e.target.value) : undefined })} /></label><label className="field"><span>{t('Ricarica')}</span><select aria-label={t('{label}: ricarica', { label })} value={value.refresh ?? 'manual'} onChange={(e) => change({ ...value, refresh: e.target.value as NonNullable<ClassFeatureText['refresh']> })}>{(['manual', 'scene', 'rest', 'longRest', 'session'] as const).map((r) => <option key={r} value={r}>{({ manual: t('Manuale'), scene: t('Scena'), rest: t('Ogni riposo'), longRest: t('Riposo lungo'), session: t('Sessione') })[r]}</option>)}</select></label></div></details>
    </div>
  )
}

/** Finestra di modifica: si lavora su una copia e si salva alla fine */
function CustomClassModal({ initial, onClose }: { initial: CustomClass; onClose: () => void }) {
  const upsertClass = useStore((s) => s.upsertClass)
  const cardDomains = useStore((s) => s.domainCards)
  const homebrew = useStore((s) => s.homebrew ?? EMPTY_HOMEBREW)
  const [c, setC] = useState(initial)
  const set = (patch: Partial<CustomClass>) => setC((x) => ({ ...x, ...patch }))
  const problems = customClassProblems(c)
  const dirty = JSON.stringify(c) !== JSON.stringify(initial)
  // i domini del manuale e quelli delle carte personalizzate
  const domains = useMemo(() => [...new Set([...DOMAINS, ...homebrew.domains.map((d) => d.name), ...cardDomains.map((d) => d.domain).filter(Boolean)])], [cardDomains, homebrew])

  const save = () => {
    upsertClass({ ...c, name: c.name.trim(), features: c.features.filter((f) => f.name.trim() || f.text.trim()), subclasses: c.subclasses.filter((s) => s.name.trim() || s.text.trim()) })
    notify(t('Classe «{trim}» salvata.', { trim: c.name.trim() }), { kind: 'success' })
    onClose()
  }

  return (
    <Modal title={initial.name ? t('Classe della casa — {name}', { name: initial.name }) : t('Nuova classe della casa')} onClose={onClose} wide dirty={dirty}>
      <div className="stack">
        <div className="fields">
          <Field label={t('Nome')}>
            <input value={c.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('Evocatore')} />
          </Field>
          <Field label={t('Provenienza')}>
            <input value={c.origin} onChange={(e) => set({ origin: e.target.value })} list="custom-class-origins" />
          </Field>
          <datalist id="custom-class-origins">
            <option value={t('Della casa')} />
            <option value="Playtest" />
            <option value={t('Comunità')} />
          </datalist>
          {[0, 1].map((i) => (
            <Field key={i} label={t('Dominio {n}', { n: i + 1 })}>
              <select
                aria-label={t('Dominio {n}', { n: i + 1 })}
                value={c.domains[i]}
                onChange={(e) => {
                  const next: [string, string] = [c.domains[0], c.domains[1]]
                  next[i] = e.target.value
                  set({ domains: next })
                }}
              >
                <option value="">{t('Scegli…')}</option>
                {domains.map((d) => (
                  <option key={d} value={d}>
                    {domainLabel(d)}
                  </option>
                ))}
              </select>
            </Field>
          ))}
          <NumberField label={t('Evasione iniziale')} value={c.evasion} min={0} max={20} onChange={(n) => set({ evasion: n })} />
          <NumberField label={t('PF iniziali')} value={c.hp} min={1} max={12} onChange={(n) => set({ hp: n })} />
        </div>
        <small className="muted">{t('Nel manuale: Evasione da 9 a 12, PF da 5 a 7; due domini diversi.')}</small>

        <fieldset className="mood-fieldset stack tight">
          <legend>{t('Privilegio della Speranza (3 Speranza)')}</legend>
          <FeatureFields label={t('privilegio della Speranza')} value={c.hopeFeature} onChange={(hopeFeature) => set({ hopeFeature })} />
        </fieldset>

        <fieldset className="mood-fieldset stack tight">
          <legend>{t('Privilegi di classe')}</legend>
          {c.features.map((f, i) => (
            <FeatureFields
              key={i}
              label={t('privilegio {n}', { n: i + 1 })}
              value={f}
              onChange={(v) => set({ features: c.features.map((x, j) => (j === i ? v : x)) })}
              onRemove={() => set({ features: c.features.filter((_, j) => j !== i) })}
            />
          ))}
          <div className="row">
            <button className="small" onClick={() => set({ features: [...c.features, { name: '', text: '' }] })}>
              {t('Aggiungi un privilegio')}
            </button>
          </div>
        </fieldset>

        <fieldset className="mood-fieldset stack tight">
          <legend>{t('Sottoclassi')}</legend>
          {c.subclasses.map((s, i) => (
            <div key={i} className="stack tight custom-feature">
              <div className="row tight">
                <input
                  className="grow"
                  value={s.name}
                  onChange={(e) => set({ subclasses: c.subclasses.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
                  placeholder={t('Nome della sottoclasse')}
                  aria-label={t('Nome della sottoclasse {n}', { n: i + 1 })}
                />
                <select
                  value={s.spellcast}
                  onChange={(e) => set({ subclasses: c.subclasses.map((x, j) => (j === i ? { ...x, spellcast: e.target.value as TraitKey | '' } : x)) })}
                  aria-label={t('Tratto da incantatore della sottoclasse {n}', { n: i + 1 })}
                >
                  <option value="">{t('Nessun tratto da incantatore')}</option>
                  {TRAITS.map((item) => (
                    <option key={item.key} value={item.key}>
                      {t('Incantatore: {name}', { name: item.name })}
                    </option>
                  ))}
                </select>
                <button className="small ghost" onClick={() => set({ subclasses: c.subclasses.filter((_, j) => j !== i) })} aria-label={t('Togli la sottoclasse {n}', { n: i + 1 })}>
                  <Icon name="close" />
                </button>
              </div>
              <textarea
                rows={3}
                value={s.text}
                onChange={(e) => set({ subclasses: c.subclasses.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })}
                placeholder={t('Privilegi di Base, Specializzazione e Maestria')}
                aria-label={t('Privilegi della sottoclasse {n}', { n: i + 1 })}
              />
              <small>{t('Il testo precedente resta intatto. Aggiungi qui capacità separate per ciascuna tappa.')}</small>
              {SUBCLASS_STAGES.map((stage) => <fieldset className="mood-fieldset stack tight" key={stage}><legend>{SUBCLASS_STAGE_LABEL[stage]}</legend>{(s.stages?.[stage] ?? []).map((f, index) => <FeatureFields key={index} label={t('sottoclasse {n} {stage} {n2}', { n: i + 1, stage, n2: index + 1 })} value={f} onChange={(feature) => set({ subclasses: c.subclasses.map((sub, j) => j === i ? { ...sub, stages: { ...sub.stages, [stage]: (sub.stages?.[stage] ?? []).map((x, n) => n === index ? feature : x) } } : sub) })} onRemove={() => set({ subclasses: c.subclasses.map((sub, j) => j === i ? { ...sub, stages: { ...sub.stages, [stage]: (sub.stages?.[stage] ?? []).filter((_, n) => n !== index) } } : sub) })} />)}<button className="small" onClick={() => set({ subclasses: c.subclasses.map((sub, j) => j === i ? { ...sub, stages: { ...sub.stages, [stage]: [...(sub.stages?.[stage] ?? []), { name: '', text: '' }] } } : sub) })}>{t('Aggiungi {SUBCLASS_STAGE_LABEL} · sottoclasse {n}', { SUBCLASS_STAGE_LABEL: SUBCLASS_STAGE_LABEL[stage], n: i + 1 })}</button></fieldset>)}
            </div>
          ))}
          <div className="row">
            <button className="small" onClick={() => set({ subclasses: [...c.subclasses, { name: '', spellcast: '', text: '' }] })}>
              {t('Aggiungi una sottoclasse')}
            </button>
          </div>
        </fieldset>

        <Field label={t('Domande di background (una per riga)')}>
          <textarea rows={4} value={(c.backgroundQuestions ?? []).join('\n')} onChange={(e) => set({ backgroundQuestions: e.target.value.split('\n') })} placeholder={t('Quale evento ti ha spinto a diventare un avventuriero?')} />
        </Field>

        <Field label={t('Note (oggetti iniziali, domande di background, legami)')}>
          <textarea rows={3} value={c.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>

        {problems.length > 0 && (
          <ul className="callout warn custom-problems">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        <div className="row">
          <button className="primary" disabled={!c.name.trim()} onClick={save}>
            {t('Salva')}
          </button>
          <button className="ghost" onClick={onClose}>
            {t('Annulla')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** Compendio → Classi della casa: classi di playtest o homebrew, usabili come quelle del manuale */
export function CustomClassLibrary() {
  const classes = useStore((s) => s.customClasses)
  const pcs = useStore((s) => s.pcs)
  const { upsertClass, removeClass } = useStore.getState()
  const [editing, setEditing] = useState<CustomClass | null>(null)
  const [from, setFrom] = useState('')

  const remove = async (c: CustomClass) => {
    const users = pcs.filter((p) => p.classId === c.id).map((p) => p.name)
    const ok = await confirmDialog({
      title: t('Eliminare la classe «{name}»?', { name: c.name }),
      message: users.length
        ? t('La usano {join}: le loro schede restano, ma senza i valori e i privilegi della classe finché non la ricrei o la reimporti con una scheda completa.', { join: users.join(', ') })
        : t('Le schede delle altre campagne che la usano restano, ma senza i valori della classe.'),
      confirmLabel: t('Elimina'),
      danger: true,
    })
    if (ok) removeClass(c.id)
  }

  return (
    <div className="stack">
      <HomebrewLab />
      <div className="row between">
        <small className="muted">{t('Classi di playtest o della casa: si scelgono nella scheda del PG come quelle del manuale e viaggiano con le schede esportate complete. Restano in questo browser e nel backup.')}</small>
        <div className="row tight">
          <select value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t('Valori di partenza')}>
            <option value="">{t('Da zero')}</option>
            {CLASS_IDS.map((id) => (
              <option key={id} value={id}>
                {t('Parti da: {name}', { name: CLASSES[id].name })}
              </option>
            ))}
          </select>
          <button className="primary" onClick={() => setEditing(newCustomClass(from ? CLASSES[from as keyof typeof CLASSES] : undefined))}>
            {t('+ Nuova classe')}
          </button>
        </div>
      </div>
      {classes.length === 0 && <Empty>{t('Nessuna classe della casa. Creane una da zero o partendo dai valori di una classe del manuale.')}</Empty>}
      <div className="grid cols-2">
        {classes.map((c) => {
          const users = pcs.filter((p) => p.classId === c.id)
          return (
            <div key={c.id} className="card stack tight">
              <div className="card-title">
                <h3>{c.name || t('Classe senza nome')}</h3>
                <span className="tag">{c.origin || t('della casa')}</span>
                {users.length > 0 && <span className="tag hope">{users.length === 1 ? t('1 PG') : t('{usersCount} PG', { usersCount: users.length })}</span>}
              </div>
              <small>
                {c.domains.filter(Boolean).map(domainLabel).join(' + ') || t('domini da scegliere')}{' '}{t('· Evasione {evasion} · PF {hp}', { evasion: c.evasion, hp: c.hp })}
              </small>
              {c.hopeFeature.name && (
                <small>
                  <b>{t('Speranza:')}</b> {c.hopeFeature.name}
                </small>
              )}
              {c.subclasses.length > 0 && (
                <small className="muted">
                  {t('Sottoclassi: {join}', { join: c.subclasses.map((s) => s.name + (s.spellcast ? ` (${traitLabel(s.spellcast)})` : '')).join(', ') })}
                </small>
              )}
              <div className="row tight">
                <button className="small" onClick={() => setEditing(c)}>
                  {t('Modifica')}
                </button>
                <button
                  className="small"
                  onClick={() => {
                    const copy = { ...structuredClone(c), id: newCustomClass().id, name: t('{name} (copia)', { name: c.name }) }
                    upsertClass(copy)
                  }}
                >
                  {t('Duplica')}
                </button>
                <button className="small danger" onClick={() => void remove(c)}>
                  {t('Elimina')}
                </button>
              </div>
            </div>
          )
        })}
      </div>
      {editing && <CustomClassModal initial={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
