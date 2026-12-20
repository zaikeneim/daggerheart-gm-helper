import { useState } from 'react'
import type { PC } from '../../types.ts'
import { corePhysicalDamageBonus, coreThresholdBonus, coreTrackBonuses } from '../../rules/coreBonuses.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

/** Nessuna ipotesi sui correttivi delle schede importate o già modificate dal GM. */
export function CoreBonusSettings({ pc, onChange }: { pc: PC; onChange: (patch: Partial<PC>) => void }) {
  const [open, setOpen] = useState(false)
  const [included, setIncluded] = useState(true)
  const automatic = pc.coreRules === 'automatic'
  const preview = { ...pc, coreRules: 'automatic' as const }
  const tracks = coreTrackBonuses(pc)
  return (
    <div className="callout stack tight">
      <div className="row between">
        <b>{t('Bonus core:')}{' '}{automatic ? t('automatici') : t('manuali')}</b>
        <button className="small ghost" onClick={() => setOpen(true)}>{t('Verifica bonus core')}</button>
      </div>
      <small>{automatic ? t('Bonus iniziali di origine/sottoclasse inclusi nei massimi; bonus core permanenti e condizionali calcolati con fonte visibile. I presupposti narrativi richiedono conferma del GM.') : t('Valori esistenti conservati: nessun bonus core numerico aggiunto automaticamente. Verifica i correttivi già inseriti prima di attivare il calcolo.')}</small>
      {open && (
        <Modal title={t('Verifica bonus core')} onClose={() => setOpen(false)}>
          <p>{t('Con il calcolo automatico: +{coreThresholdBonus} alle soglie e +{corePhysicalDamageBonus} ai danni fisici del Guerriero. Questi bonus si aggiungono ai valori di base: rimuovi prima eventuali correzioni equivalenti inserite a mano.', { coreThresholdBonus: coreThresholdBonus(preview), corePhysicalDamageBonus: corePhysicalDamageBonus(preview) })}</p>
          {!automatic && (
            <label>
              <input type="checkbox" checked={included} onChange={(e) => setIncluded(e.target.checked)} />{' '}{t('I massimi attuali includono già i bonus di origine/sottoclasse (+{hp} PF, +{stress} Stress)', { hp: tracks.hp, stress: tracks.stress })}
            </label>
          )}
          <div className="row">
            <button className="primary" onClick={() => {
              onChange(automatic ? { coreRules: 'manual' } : { coreRules: 'automatic', hpMax: Math.min(12, pc.hpMax + (included ? 0 : tracks.hp)), stressMax: Math.min(12, pc.stressMax + (included ? 0 : tracks.stress)) })
              setOpen(false)
            }}>{automatic ? t('Passa al calcolo manuale') : t('Attiva calcolo automatico')}</button>
            <button onClick={() => setOpen(false)}>{t('Annulla')}</button>
          </div>
          {automatic && <small>{t('Passando al manuale soglie e danni non ricevono più questi bonus; PF e Stress registrati restano invariati.')}</small>}
        </Modal>
      )}
    </div>
  )
}
