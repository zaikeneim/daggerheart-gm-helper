import { useState } from 'react'
import type { CardUsageRule, PcDomainCard } from '../../types.ts'
import { REFRESH_LABEL } from '../../rules/effects.ts'
import { cardUsage } from '../../rules/equipment.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal, NumberField } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export function CardUsageDialog({ pcId, card, onClose }: { pcId: string; card: PcDomainCard; onClose: () => void }) {
  const [rule, setRule] = useState<Omit<CardUsageRule, 'used'>>(card.usage ?? { max: 1, refresh: cardUsage(card.card.text) ?? 'manual', hopeCost: 0, stressCost: 0, armorCost: 0 })
  const [problem, setProblem] = useState('')
  return <Modal title={t('Limiti e costi · {name}', { name: card.card.name })} onClose={onClose}>
    <p>{t('Conferma i parametri dalla tua carta. L’app non interpreta l’intero privilegio: condizioni narrative, bersagli ed eventuali effetti si risolvono al tavolo. Costi e utilizzo verranno spesi insieme.')}</p>
    <div className="fields">
      <NumberField label={t('Utilizzi massimi')} min={1} max={100} value={rule.max} onChange={(max) => setRule({ ...rule, max })} />
      <label className="field">{t('Ricarica della carta')}<select aria-label={t('Ricarica della carta')} value={rule.refresh} onChange={(e) => setRule({ ...rule, refresh: e.target.value as CardUsageRule['refresh'] })}>{Object.entries(REFRESH_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <NumberField label={t('Costo Speranza per uso')} min={0} max={12} value={rule.hopeCost} onChange={(hopeCost) => setRule({ ...rule, hopeCost })} />
      <NumberField label={t('Costo Stress per uso')} min={0} max={12} value={rule.stressCost} onChange={(stressCost) => setRule({ ...rule, stressCost })} />
      <NumberField label={t('Costo Armatura per uso')} min={0} max={12} value={rule.armorCost} onChange={(armorCost) => setRule({ ...rule, armorCost })} />
    </div>
    <small>{t('La configurazione conserva gli utilizzi già spesi. Per una correzione usa la ricarica manuale con conferma del GM.')}</small>
    {problem && <p role="alert">{problem}</p>}
    <div className="row"><button className="primary" onClick={() => { const error = useStore.getState().actPcCard(pcId, { kind: 'configure', cardId: card.id, usage: rule }); if (error) setProblem(error); else onClose() }}>{t('Conferma limiti e costi')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
  </Modal>
}
