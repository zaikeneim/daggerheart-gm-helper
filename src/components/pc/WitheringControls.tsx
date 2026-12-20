import type { Campaign } from '../../types.ts'
import type { IncomingDamagePlan } from '../../rules/incomingDamage.ts'
import { planWithering, witheringAvailable, witheringTracker, type WitheringRequest } from '../../rules/withering.ts'
import { t } from '../../i18n/i18n.ts'

export function WitheringControls({ campaign, preview, value, onChange }: { campaign: Campaign; preview?: IncomingDamagePlan; value: WitheringRequest | null; onChange: (value: WitheringRequest | null) => void }) {
  if (!witheringAvailable(campaign)) return null
  const tracker = witheringTracker(campaign)
  const planned = value ? planWithering(campaign, preview, value) : undefined
  return <fieldset className="stack tight"><legend>{t('La Selva Avvizzente · corruzione')}</legend>
    <label><input type="checkbox" checked={!!value} disabled={!tracker.tracker} onChange={(e) => onChange(e.target.checked ? { confirmed: true } : null)} />{t('La fonte è un avversario o ambiente Avvizzito')}</label>
    <small>{t('Solo danno Grave dopo l’Armatura e le altre riduzioni di gravità: il destinatario effettivo riceve un gettone, poi tira il Dado Paura. Un risultato entro i gettoni assegna una cicatrice e li azzera.')}</small>
    {tracker.problem && <small role="status">{tracker.problem}</small>}
    {value && <>
      <label className="field">{t('Dado Paura · corruzione')}<input type="number" min={1} max={12} value={value.value ?? ''} placeholder={t('Vuoto: tira d12 con Applica')} onChange={(e) => onChange({ ...value, value: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
      {planned?.problem ? <small role="status">{planned.problem}</small> : <small>{t('{tokens} gettoni dopo questo danno.', { tokens: planned?.tokens })}{value.value !== undefined && planned?.tokens !== undefined ? value.value <= planned.tokens ? t(' Cicatrice: gettoni azzerati e massimo di Speranza ridotto.') : t(' Nessuna cicatrice: i gettoni restano.') : t(' Il dado verrà tirato soltanto con Applica.')}</small>}
      <small>{t('Nessun premio ordinario di Speranza o Paura. Il tiro e il danno si applicano insieme. Se il PG muore con gettoni, la Selva reclama il corpo: risolvi questa conseguenza nella narrazione.')}</small>
    </>}
  </fieldset>
}
