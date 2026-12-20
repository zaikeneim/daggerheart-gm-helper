import type { PC } from '../../types.ts'
import { fearConversionOptions, type FearConversionChoice } from '../../rules/fearConversion.ts'
import { t } from '../../i18n/i18n.ts'

export function FearConversionOptions({ party, actorId, choice, confirmed, disabled, onChange, onConfirm }: { party: PC[]; actorId: string; choice: FearConversionChoice | null; confirmed: boolean; disabled: boolean; onChange: (choice: FearConversionChoice | null) => void; onConfirm: (value: boolean) => void }) {
  const options = fearConversionOptions(party, actorId)
  if (!options.length && !choice) return null
  const key = (c: FearConversionChoice) => `${c.kind}:${c.ownerId}`
  return <details><summary>{t('Se il tiro è con Paura · privilegi HF')}</summary><div className="stack tight">
    <label className="field">{t('Conversione condizionale')}<select aria-label={t('Conversione condizionale Paura in Speranza')} disabled={disabled} value={choice ? key(choice) : ''} onChange={(e) => { onChange(options.find((o) => key(o.choice) === e.target.value)?.choice ?? null); onConfirm(false) }}>
      <option value="">{t('Nessuna')}</option>{options.map((o) => <option key={key(o.choice)} value={key(o.choice)}>{o.name} · {o.refresh === 'session' ? '1/sessione' : t('1/riposo lungo')}</option>)}
    </select></label>
    <small>{t('Scegli prima di registrare: l’uso si consuma solo se il risultato finale è con Paura, dopo eventuale rilancio Focus. Totale, dadi e successo non cambiano. Premi e conseguenze si applicano una volta sola; una reazione non assegna premi ordinari.')}</small>
    {choice && <label><input type="checkbox" disabled={disabled} checked={confirmed} onChange={(e) => onConfirm(e.target.checked)} />{t('Confermo il privilegio e, per Aura Benedetta, l’alleato Ravvicinato')}</label>}
  </div></details>
}
