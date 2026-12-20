import { useMemo, useState } from 'react'
import { adversaryWarnings } from '../rules/adversaryBuilder.ts'
import { ADVERSARY_TYPES, ENVIRONMENT_TYPE_NAME, IMPROVISED_STATS, RANGES } from '../rules/constants.ts'
import { uid, useStore } from '../store/useStore.ts'
import type { AdversaryTemplate, AdversaryType, EnvironmentTemplate, EnvironmentType, Feature, FeatureKind, Tier } from '../types.ts'
import { Field, Modal, NumberField } from './common.tsx'
import { PortraitField } from './PortraitField.tsx'
import { Icon } from './ui/Icon.tsx'
import { adversaryTypeLabel, environmentTypeLabel, rangeLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'

function parseExperiences(text: string) {
  return text
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = p.match(/^(.*?)\s*([+-]\d+)$/)
      return m ? { name: m[1], bonus: parseInt(m[2], 10) } : { name: p, bonus: 0 }
    })
}

function FeaturesEditor({ features, onChange }: { features: Feature[]; onChange: (f: Feature[]) => void }) {
  const update = (i: number, patch: Partial<Feature>) => onChange(features.map((f, j) => (j === i ? { ...f, ...patch } : f)))
  return (
    <div className="stack tight">
      {features.map((f, i) => (
        <div key={i} className="panel flat stack tight">
          <div className="row">
            <input className="grow" value={f.name} placeholder={t('Nome')} onChange={(e) => update(i, { name: e.target.value })} />
            <select value={f.kind} onChange={(e) => update(i, { kind: e.target.value as FeatureKind })}>
              <option value="Passive">{t('Passiva')}</option>
              <option value="Action">{t('Azione')}</option>
              <option value="Reaction">{t('Reazione')}</option>
            </select>
            <label title={t('Paura da spendere')}>
              {t('Paura')}
              <input type="number" min={0} value={f.fearCost ?? 0} onChange={(e) => update(i, { fearCost: parseInt(e.target.value, 10) || undefined })} />
            </label>
            <button className="small ghost" onClick={() => onChange(features.filter((_, j) => j !== i))} aria-label={t('Rimuovi')}>
              <Icon name="close" />
            </button>
          </div>
          <textarea rows={2} value={f.text} placeholder={t('Effetto')} onChange={(e) => update(i, { text: e.target.value })} />
        </div>
      ))}
      <button className="small" onClick={() => onChange([...features, { name: '', kind: 'Action', text: '' }])}>
        {t('+ Caratteristica')}
      </button>
    </div>
  )
}

export function AdversaryEditor({ initial, onClose, onSaved }: { initial: AdversaryTemplate; onClose: () => void; onSaved?: (saved: AdversaryTemplate) => void }) {
  const upsert = useStore((s) => s.upsertAdversary)
  const library = useStore((s) => s.adversaries)
  const [a, setA] = useState<AdversaryTemplate>(initial)
  const set = (patch: Partial<AdversaryTemplate>) => setA({ ...a, ...patch })
  const [expText, setExpText] = useState(initial.experiences.map((e) => `${e.name} ${e.bonus >= 0 ? '+' : ''}${e.bonus}`).join(', '))
  const hint = IMPROVISED_STATS[a.tier]
  // nuovi avversari e copie di quelli dei libri sono del tavolo; quelli delle avventure restano come sono finché il GM non decide
  const [isNew] = useState(() => !useStore.getState().adversaries.some((x) => x.id === initial.id))
  const homebrew = a.homebrew ?? (isNew || initial.source === 'import')
  const warnings = useMemo(() => adversaryWarnings(a, library), [a, library])

  return (
    <Modal title={initial.source === 'import' ? t('Copia di {name}', { name: initial.name }) : a.name} onClose={onClose} wide dirty={a !== initial}>
      <PortraitField kind="avversario" name={a.name} imageKey={a.portraitKey} onChange={(portraitKey) => set({ portraitKey })} />
      <div className="fields">
        <Field label={t('Nome')}>
          <input value={a.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label={t('Rango')}>
          <select value={a.tier} onChange={(e) => set({ tier: parseInt(e.target.value, 10) as Tier })}>
            {[1, 2, 3, 4].map((item) => (
              <option key={item} value={item}>
                {t('Rango {t}', { t: item })}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Tipo')}>
          <select value={a.type} onChange={(e) => set({ type: e.target.value as AdversaryType })}>
            {ADVERSARY_TYPES.map((item) => (
              <option key={item.type} value={item.type}>
                {t('{name} ({cost} PB)', { name: adversaryTypeLabel(item.type), cost: item.cost })}
              </option>
            ))}
          </select>
        </Field>
        <NumberField label={t('Difficoltà')} value={a.difficulty} onChange={(n) => set({ difficulty: n })} />
        <NumberField label={t('Soglia Maggiore (0 = nessuna)')} value={a.major ?? 0} onChange={(n) => set({ major: n > 0 ? n : null })} />
        <NumberField label={t('Soglia Grave (0 = nessuna)')} value={a.severe ?? 0} onChange={(n) => set({ severe: n > 0 ? n : null })} />
        <NumberField label={t('PF')} value={a.hp} min={1} onChange={(n) => set({ hp: Math.max(1, n) })} />
        <NumberField label={t('Stress')} value={a.stress} min={0} onChange={(n) => set({ stress: Math.max(0, n) })} />
        <NumberField label={t('Modificatore d\'attacco')} value={a.atk} onChange={(n) => set({ atk: n })} />
        <Field label={t('Nome attacco')}>
          <input value={a.attackName} onChange={(e) => set({ attackName: e.target.value })} />
        </Field>
        <Field label={t('Portata')}>
          <select value={a.range} onChange={(e) => set({ range: e.target.value })}>
            {RANGES.map((r) => (
              <option key={r.en} value={r.en}>
                {rangeLabel(r.en)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Danno')}>
          <input value={a.damage} onChange={(e) => set({ damage: e.target.value })} placeholder="2d8+3" />
        </Field>
        <Field label={t('Tipo di danno')}>
          <select value={a.damageType} onChange={(e) => set({ damageType: e.target.value })}>
            <option value="phy">{t('Fisico')}</option>
            <option value="mag">{t('Magico')}</option>
            <option value="phy/mag">{t('Fisico/Magico')}</option>
          </select>
        </Field>
        {a.type === 'Horde' && (
          <Field label={t('Danno a metà PF')}>
            <input value={a.hordeDamage ?? ''} onChange={(e) => set({ hordeDamage: e.target.value || undefined })} />
          </Field>
        )}
        {a.type === 'Horde' && (
          <NumberField label={t('Orda (X/PF)')} value={a.hordePerHp ?? 0} min={0} onChange={(n) => set({ hordePerHp: n > 0 ? n : undefined })} />
        )}
        {a.type === 'Minion' && (
          <NumberField label={t('Seguace (X)')} value={a.minionThreshold ?? 0} onChange={(n) => set({ minionThreshold: n || undefined })} />
        )}
      </div>
      <small className="muted">
        {t('Riferimento tier {tier}: attacco +{atk}, danno {damageLow}–{damageHigh}, Difficoltà {difficulty}, soglie {major}', { tier: a.tier, atk: hint.atk, damageLow: hint.damageLow, damageHigh: hint.damageHigh, difficulty: hint.difficulty, major: hint.major })}/{hint.severe}.
      </small>
      {warnings.length > 0 && (
        <details className="callout" open aria-label={t('Controlli sui valori')}>
          <summary>{t('Controlli · {warningsCount} (non bloccanti)', { warningsCount: warnings.length })}</summary>
          <ul>
            {warnings.map((w) => (
              <li key={w.text}>{w.text}</li>
            ))}
          </ul>
        </details>
      )}
      <label>
        <input type="checkbox" checked={homebrew} onChange={(e) => set({ homebrew: e.target.checked })} />{' '}{t('Homebrew: creato o modificato dal tavolo (cartellino nel compendio, in scontro e sullo schermo dei giocatori)')}
      </label>
      <Field label={t('Descrizione')}>
        <input value={a.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <Field label={t('Motivazioni e tattiche')}>
        <input value={a.motives} onChange={(e) => set({ motives: e.target.value })} />
      </Field>
      <Field label={t('Esperienze (es. Imboscata +2, Intimidire +3)')}>
        <input value={expText} onChange={(ev) => setExpText(ev.target.value)} />
      </Field>
      <h4>{t('Caratteristiche')}</h4>
      <FeaturesEditor features={a.features} onChange={(features) => set({ features })} />
      <div className="row">
        <button
          className="primary"
          onClick={() => {
            const saved: AdversaryTemplate = { ...a, experiences: parseExperiences(expText), source: 'custom', homebrew, id: initial.source === 'import' ? uid('adv') : a.id }
            upsert(saved)
            onSaved?.(saved)
            onClose()
          }}
        >
          {t('Salva')}
        </button>
        <button onClick={onClose}>{t('Annulla')}</button>
      </div>
    </Modal>
  )
}

export function EnvironmentEditor({ initial, onClose, onSave }: { initial: EnvironmentTemplate; onClose: () => void; onSave?: (environment: EnvironmentTemplate) => void }) {
  const upsert = useStore((s) => s.upsertEnvironment)
  const [e, setE] = useState<EnvironmentTemplate>(initial)
  const set = (patch: Partial<EnvironmentTemplate>) => setE({ ...e, ...patch })
  return (
    <Modal title={e.name} onClose={onClose} wide dirty={e !== initial}>
      <div className="fields">
        <Field label={t('Nome')}>
          <input value={e.name} onChange={(ev) => set({ name: ev.target.value })} />
        </Field>
        <Field label={t('Rango')}>
          <select value={e.tier} onChange={(ev) => set({ tier: parseInt(ev.target.value, 10) as Tier })}>
            {[1, 2, 3, 4].map((item) => (
              <option key={item} value={item}>
                {t('Rango {t}', { t: item })}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Tipo')}>
          <select value={e.type} onChange={(ev) => set({ type: ev.target.value as EnvironmentType })}>
            {(Object.keys(ENVIRONMENT_TYPE_NAME) as EnvironmentType[]).map((item) => (
              <option key={item} value={item}>
                {environmentTypeLabel(item)}
              </option>
            ))}
          </select>
        </Field>
        <NumberField label={t('Difficoltà')} value={e.difficulty ?? 0} onChange={(n) => set({ difficulty: n || null })} />
      </div>
      <Field label={t('Descrizione')}>
        <input value={e.description} onChange={(ev) => set({ description: ev.target.value })} />
      </Field>
      <Field label={t('Impeti (cosa \'vuole\' il luogo)')}>
        <input value={e.impulses} onChange={(ev) => set({ impulses: ev.target.value })} />
      </Field>
      <Field label={t('Avversari possibili')}>
        <input value={e.potentialAdversaries} onChange={(ev) => set({ potentialAdversaries: ev.target.value })} />
      </Field>
      <h4>{t('Caratteristiche')}</h4>
      <FeaturesEditor features={e.features} onChange={(features) => set({ features })} />
      <div className="row">
        <button
          className="primary"
          onClick={() => {
            if (onSave) onSave(e)
            else upsert({ ...e, source: 'custom', id: initial.source === 'import' ? uid('env') : e.id })
            onClose()
          }}
          disabled={!e.name.trim()}
        >
          {t('Salva')}
        </button>
        <button onClick={onClose}>{t('Annulla')}</button>
      </div>
    </Modal>
  )
}
