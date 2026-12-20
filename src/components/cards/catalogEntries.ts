import type { PrintedCard, PrintedCardKind, PrintedDeck } from '../../import/printedCards.ts'
import { domainLabel } from '../../rules/constants.ts'
import { SUBCLASS_STAGE_LABEL } from '../../rules/leveling.ts'
import type { Armor, LootEntry, Weapon } from '../../types.ts'
import { weaponSummary } from '../../utils.ts'
import type { IconName } from '../ui/Icon.tsx'
import { domainIconName } from '../ui/gameGlyphs.ts'
import { cardTypeLabel } from '../../i18n/labels.ts'
import { t } from '../../i18n/i18n.ts'

export const PRINTED_CARDS_TAB = 'carte-stampabili'

export const PRINTED_KIND = {
  subclass: { label: t('Sottoclasse'), filter: t('Sottoclassi'), alias: 'subclass', icon: 'dice-spellcast' },
  ancestry: { label: t('Origine'), filter: t('Origini'), alias: 'ancestry', icon: 'narrative-background' },
  community: { label: t('Comunità'), filter: t('Comunità'), alias: 'community', icon: 'narrative-bonds' },
  domain: { label: t('Dominio'), filter: t('Carte dominio'), alias: 'domain', icon: 'book' },
  transformation: { label: t('Trasformazione'), filter: t('Trasformazioni'), alias: 'transformation', icon: 'trait-instinct' },
} as const satisfies Record<PrintedCardKind, { label: string; filter: string; alias: string; icon: IconName }>

export const PRINTED_DECK = { core: t('Manuale base'), 'hope-fear': 'Hope & Fear' } satisfies Record<PrintedDeck, string>

export function printedCatalogEntry(card: PrintedCard) {
  const deck = card.deck ?? 'core'
  const family = PRINTED_KIND[card.kind]
  const subtitle = [
    family.label,
    card.stage && SUBCLASS_STAGE_LABEL[card.stage],
    card.spellcastTrait && t('Tratto da incantatore: {spellcastTrait}', { spellcastTrait: card.spellcastTrait }),
    card.domain && domainLabel(card.domain),
    card.level !== undefined && t('Livello {level}', { level: card.level }),
    card.cardType && cardTypeLabel(card.cardType),
    card.recallCost !== undefined && t('Richiamo {recallCost}', { recallCost: card.recallCost }),
    PRINTED_DECK[deck],
  ].filter(Boolean).join(' · ')

  return {
    id: `${deck}:${card.code}`,
    title: card.name || card.title,
    icon: card.domain ? domainIconName(card.domain) : family.icon,
    text: card.description || card.features[0]?.text || card.text,
    subtitle,
    terms: [card.title, card.text, card.domain ?? '', family.alias, subtitle],
    card,
  }
}

export function weaponCatalogEntry(weapon: Weapon) {
  const subtitle = [
    t('Rango {tier}', { tier: weapon.tier }), weapon.category === 'primary' ? t('Primaria') : t('Secondaria'),
    weaponSummary(weapon), weapon.frame,
  ].filter(Boolean).join(' · ')
  const icon: IconName = weapon.damageType.includes('mag') ? 'dice-magic' : 'dice-physical'
  return { id: weapon.id, title: weapon.name, icon, subtitle, text: weapon.feature, terms: [subtitle, weapon.feature, 'arma weapon'] }
}

export function armorCatalogEntry(armor: Armor) {
  const subtitle = [
    t('Rango {tier}', { tier: armor.tier }), t('Soglie base {baseMajor}/{baseSevere}', { baseMajor: armor.baseMajor, baseSevere: armor.baseSevere }), t('Armatura {baseScore}', { baseScore: armor.baseScore }), armor.frame,
  ].filter(Boolean).join(' · ')
  return { id: armor.id, title: armor.name, icon: 'resource-armor' as const, subtitle, text: armor.feature, terms: [subtitle, armor.feature, 'armatura armor'] }
}

export function lootCatalogEntry(loot: LootEntry) {
  const subtitle = t('{kind} · Tiro {roll}', { kind: loot.kind === 'item' ? t('Oggetto') : t('Consumabile'), roll: loot.roll })
  return { id: loot.id, title: loot.name, icon: 'session-loot' as const, subtitle, text: loot.text, terms: [subtitle, loot.text, 'bottino loot'] }
}
