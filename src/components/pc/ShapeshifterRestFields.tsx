import type { PrintedCard } from '../../import/printedCards.ts'
import type { PC } from '../../types.ts'
import { HOPE_FEAR_OPTIONS } from '../../rules/constants.ts'
import { ancestryFeatureIndex, currentAncestryKey, resolvedHeritage, shapeshifterMask } from '../../rules/heritage.ts'
import { changeShapeshifter, configureShapeshifter, shapeshifterAncestryOptions } from '../../rules/shapeshifter.ts'
import { useStore } from '../../store/useStore.ts'
import { t } from '../../i18n/i18n.ts'

export interface ShapeshifterRestDraft { ancestry: string; feature?: 0 | 1 }

export default function ShapeshifterRestFields({ pc, slot, cards, value, disabled, onChange, onSetup }: { pc: PC; slot: number; cards: PrintedCard[]; value: ShapeshifterRestDraft; disabled: boolean; onChange: (draft: ShapeshifterRestDraft) => void; onSetup: () => void }) {
  const hide = useStore((s) => !!s.settings.hideHopeFear)
  const mask = shapeshifterMask(pc)
  const needsSetup = !mask || !!configureShapeshifter(pc, mask.feature).requiredNumericBase?.length
  const options = shapeshifterAncestryOptions(pc, cards).filter((o) => !hide || !HOPE_FEAR_OPTIONS.has(o.label) || o.value === currentAncestryKey(pc))
  const preview = value.ancestry ? changeShapeshifter(pc, { ancestry: value.ancestry, feature: 0 }, cards).pc : undefined
  const heritage = resolvedHeritage(preview ?? pc, cards)
  const features = heritage.ancestry.features
  return <div className="stack tight">
    {needsSetup && <><small>{mask ? t('Completa i massimi storici prima di usare Cambiare Forma.') : t('Registra la Maschera iniziale prima di usare Cambiare Forma.')}</small><button className="small" disabled={disabled} onClick={onSetup}>{t('Configura Maschera di {name}', { name: pc.name })}…</button></>}
    <label className="field">{t('Origine della Maschera')}<select aria-label={t('Origine Maschera {n} di {name}', { n: slot + 1, name: pc.name })} disabled={disabled || needsSetup} value={value.ancestry} onChange={(e) => onChange({ ancestry: e.target.value })}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
    <label className="field">{t('Privilegio della Maschera')}<select aria-label={t('Privilegio Maschera {n} di {name}', { n: slot + 1, name: pc.name })} disabled={disabled || needsSetup} value={value.feature ?? ''} onChange={(e) => onChange({ ...value, feature: e.target.value === '0' ? 0 : e.target.value === '1' ? 1 : undefined })}><option value="">{t('Scegli…')}</option>{([0, 1] as const).map((i) => <option key={i} value={i}>{t('{n}° privilegio (', { n: i + 1 })}{ancestryFeatureIndex(heritage.ancestry, i) === 0 ? t('superiore') : t('inferiore')}){features[i].name ? t(' · {name}', { name: features[i].name }) : ''}</option>)}</select></label>
    <small>{t('Una sola mossa per origine e privilegio scelti, oppure per cambiare soltanto privilegio. Quando cambi origine, descrivi al tavolo come cambia il tuo aspetto.')}</small>
  </div>
}
