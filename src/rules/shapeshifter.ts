import type { PrintedCard } from '../import/printedCards.ts'
import type { PC } from '../types.ts'
import { ANCESTRIES } from './constants.ts'
import { coreIdentityPatch, coreTrackBonuses, planCoreTrackBase, safeCoreTrackBase, type CoreIdentityOptions, type CoreTrack, type CoreTrackBase } from './coreBonuses.ts'
import { composeAncestry, currentAncestryKey, heritageOf, shapeshifterMask } from './heritage.ts'
import { canonicalHopeFearName } from './hopeFearNames.ts'
import { t } from '../i18n/i18n.ts'

export type ShapeshifterBaseline = NonNullable<CoreIdentityOptions['shapeshifterBaseline']>
export interface ShapeshifterChoice { ancestry: string; feature: 0 | 1 }
export interface ShapeshifterResult { pc?: PC; problem?: string; requiredNumericBase?: CoreTrack[] }

const nameKey = (name: string) => canonicalHopeFearName(name, 'ancestry').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase()
const validFeature = (feature: unknown): feature is 0 | 1 => feature === 0 || feature === 1

/** Una voce conserva esattamente il retaggio corrente, anche misto o personalizzato. */
export function shapeshifterAncestryOptions(pc: PC, cards: PrintedCard[]): { value: string; label: string }[] {
  const current = currentAncestryKey(pc)
  const names = [...ANCESTRIES, ...cards.filter((c) => c.kind === 'ancestry').map((c) => c.name)]
  const options = current ? [{ value: current, label: pc.heritage?.ancestry.mode === 'standard' ? pc.heritage.ancestry.ancestries[0] ?? pc.ancestry : pc.ancestry }] : []
  for (const name of names) if (!options.some((o) => nameKey(o.value) === nameKey(name))) options.push({ value: name, label: name })
  return options
}

/** Registra la prima Maschera: per i massimi automatici storici serve una conferma esplicita. */
export function configureShapeshifter(pc: PC, feature: 0 | 1, baseline?: ShapeshifterBaseline, numericBase?: Partial<CoreTrackBase>): ShapeshifterResult {
  if (!validFeature(feature)) return { problem: t('Scegli il primo o il secondo privilegio dell’origine.') }
  const ancestry = currentAncestryKey(pc)
  if (!ancestry) return { problem: t('Scegli prima l’origine attuale del personaggio.') }
  const active = pc.hf?.transformation === 'shapeshifter', mask = shapeshifterMask(pc)
  if (active && mask && mask.feature !== feature) return { problem: t('Per cambiare il privilegio attivo serve una mossa durante un riposo.') }
  if (active && mask && (pc.coreRules !== 'automatic' || safeCoreTrackBase(pc.hf?.coreTrackBase))) return { pc }
  if (active && !mask && pc.coreRules === 'automatic' && baseline !== 'legacy' && baseline !== 'alreadyAdjusted') return { problem: t('Conferma se i massimi attuali includono ancora il bonus dell’origine intera oppure sono già corretti.') }
  const hf = { ...pc.hf, transformation: 'shapeshifter' as const, shapeshifter: { ancestry, feature }, ...(!active ? { wolfForm: false } : {}) }
  if (pc.coreRules === 'automatic') {
    const reference = active && !mask ? baseline === 'alreadyAdjusted' ? { ...pc, hf } : { ...pc, hf: { ...pc.hf, transformation: null } } : pc
    const planned = planCoreTrackBase(pc, coreTrackBonuses(reference), numericBase)
    if (!planned.base) return { problem: planned.problem, requiredNumericBase: planned.requiredNumericBase }
    hf.coreTrackBase = planned.base
  }
  return { pc: { ...pc, ...coreIdentityPatch(pc, { hf }, { shapeshifterBaseline: baseline }) } }
}

/** Effetto puro di una singola mossa: nessuna risorsa o tiro, un solo delta sui massimi. */
export function changeShapeshifter(pc: PC, choice: ShapeshifterChoice, cards: PrintedCard[]): ShapeshifterResult {
  if (pc.dead || pc.hf?.transformation !== 'shapeshifter') return { problem: t('Cambiare Forma richiede un Mutaforma vivo che partecipa al riposo.') }
  if (!shapeshifterMask(pc)) return { problem: t('Configura prima la Maschera dell’origine attuale.') }
  if (!choice || typeof choice.ancestry !== 'string' || !validFeature(choice.feature)) return { problem: t('Scegli un’origine e uno solo dei suoi due privilegi.') }
  const option = shapeshifterAncestryOptions(pc, cards).find((o) => o.value === choice.ancestry || nameKey(o.value) === nameKey(choice.ancestry))
  if (!option) return { problem: t('L’origine scelta non è disponibile: usa quella attuale oppure un’origine nota o importata.') }
  const planned = pc.coreRules === 'automatic' ? planCoreTrackBase(pc, coreTrackBonuses(pc)) : undefined
  if (planned && !planned.base) return { problem: planned.problem, requiredNumericBase: planned.requiredNumericBase }
  let identity: Partial<PC> = {}
  if (option.value !== currentAncestryKey(pc)) {
    const h = heritageOf(pc)
    identity = { ancestry: option.label, heritage: { ...h, ancestry: composeAncestry(h.ancestry, { mode: 'standard', ancestries: [option.label] }, cards) } }
  }
  const next = { ...pc, ...identity }
  const hf = { ...pc.hf, shapeshifter: { ancestry: currentAncestryKey(next), feature: choice.feature }, ...(planned?.base ? { coreTrackBase: planned.base } : {}) }
  return { pc: { ...pc, ...coreIdentityPatch(pc, { ...identity, hf }, { allowShapeshifterChange: true }) } }
}
