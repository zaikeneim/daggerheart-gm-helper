import type { PC } from '../../types.ts'
import { masteryExperience, type ExperienceModes } from '../../rules/classRoll.ts'
import { rollDie } from '../../rules/dice.ts'
import { t } from '../../i18n/i18n.ts'

export function ExperiencePrivileges({ pc, entryKey, name, value, onChange }: { pc: PC; entryKey: string; name: string; value: ExperienceModes; onChange: (value: ExperienceModes) => void }) {
  const stress = value.stressKeys.includes(entryKey)
  return <div className="stack tight callout"><b>{t('{name} · Scuola della Conoscenza', { name })}</b>
    <label><input type="checkbox" checked={stress} onChange={(e) => onChange({ ...value, stressKeys: e.target.checked ? [...value.stressKeys, entryKey] : value.stressKeys.filter((key) => key !== entryKey) })} />{t('Iniziato: 1 Stress al posto della Speranza, modificatore raddoppiato')}</label>
    {masteryExperience(pc) && !stress && <div className="row"><label>{t('Padronanza Affinata · d6 (facoltativo)')}<input aria-label={t('Padronanza Affinata per {name}', { name })} type="number" min={1} max={6} value={value.mastery[entryKey] ?? ''} onChange={(e) => { const mastery = { ...value.mastery }; if (e.target.value === '') delete mastery[entryKey]; else mastery[entryKey] = Number(e.target.value); onChange({ ...value, mastery }) }} /></label><button className="small" disabled={value.mastery[entryKey] !== undefined} onClick={() => onChange({ ...value, mastery: { ...value.mastery, [entryKey]: rollDie(6) } })}>{t('Tira d6 per {name}', { name })}</button><small>{t('Con 5–6 non paghi Speranza. Il dado non raddoppia il modificatore: per farlo devi comunque pagare Stress.')}</small></div>}
  </div>
}
