import type { PC } from '../types.ts'
import { hasAncestryFeature } from './heritage.ts'
import { canonicalHopeFearName } from './hopeFearNames.ts'
import { hfUseAvailable, spendHfUse } from './hopeFearCosts.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Privilegi di origini e comunità Hope & Fear con una regola determinabile: dati e controlli,
 * mai il testo del manuale. Le conferme narrative restano al tavolo.
 */
const alive = (p: PC) => !p.dead && !p.unconscious && p.hpMarked < p.hpMax
export const hasHfCommunity = (pc: Pick<PC, 'community' | 'heritage'>, name: string) => pc.heritage?.community.mode !== 'custom' && canonicalHopeFearName(pc.community ?? '', 'community') === name

/** Ignifugo (Stirpe della Brace, primo privilegio): immunità ai danni da fiamme naturali o magiche. */
export const fireproof = (pc: PC) => hasAncestryFeature(pc, 'Stirpe della Brace', 0)
/** Dita Agili (Gnomo, primo privilegio): 2 Speranze per ritirare il dado Speranza di un tiro di Astuzia. */
export const nimbleFingers = (pc: PC) => hasAncestryFeature(pc, 'Gnomo', 0)

/** Avvampare: l'arma primaria in fiamme aggiunge 1d6 ai danni fino a fine scena. */
export const EMBER_BLAZE = 'hf:ember-blaze:'
export function emberBlazeDamage(pc: PC, weaponId?: string): string {
  return weaponId && pc.primaryWeapon?.id === weaponId && pc.effects?.some((e) => e.id === `${EMBER_BLAZE}${encodeURIComponent(weaponId)}`) ? '1d6' : ''
}

/** Occhio del Ciclone: un solo beneficio per fonte; termina col danno Grave subito dalla fonte o con un nuovo uso. */
export const EYE_OF_STORM = 'hf:eye-storm:'
export function endEyeOfStorm(pcs: PC[], ownerId: string): PC[] {
  const id = `${EYE_OF_STORM}${encodeURIComponent(ownerId)}`
  return pcs.map((p) => p.effects?.some((e) => e.id === id) ? { ...p, effects: p.effects.filter((e) => e.id !== id) } : p)
}

/** Oasi: un solo dado di una mossa di Interludio per fonte e per riposo breve, tenendo il risultato più alto. */
export const oasisSource = (pc: PC) => alive(pc) && hasHfCommunity(pc, 'Desertica')

/** Nuova Famiglia: una volta per riposo, l'Esperienza di un alleato come propria (costo 1 Speranza come le Esperienze). */
export const NEW_FAMILY = 'new-family'
export function newFamilyAvailable(pc: PC): boolean { return alive(pc) && hasHfCommunity(pc, 'Esule') && hfUseAvailable(pc, NEW_FAMILY) }
export function newFamilyExperience(pc: PC, party: PC[], allyId: string, index: number): { name: string; bonus: number } | undefined {
  const ally = party.find((p) => p.id === allyId && p.id !== pc.id && !p.dead)
  const experience = Number.isSafeInteger(index) && index >= 0 ? ally?.experiences[index] : undefined
  return newFamilyAvailable(pc) && experience?.name && Number.isSafeInteger(experience.bonus) ? { name: experience.name, bonus: experience.bonus } : undefined
}
export const spendNewFamily = (pc: PC): PC => spendHfUse(pc, NEW_FAMILY, t('Nuova Famiglia'), 'rest')
