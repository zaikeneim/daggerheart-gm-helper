import { IMPROVISED_STATS } from '../rules/constants.ts'
import { MAX_CONSUMABLE_STACK } from '../rules/equipment.ts'
import type { AdversaryTemplate, AdversaryType, CampaignFrame, EnvironmentTemplate, LootEntry, PC, Tier } from '../types.ts'
import { uid } from './useStore.ts'
import { t } from '../i18n/i18n.ts'

export function blankAdversary(tier: Tier = 1, type: AdversaryType = 'Standard'): AdversaryTemplate {
  const s = IMPROVISED_STATS[tier]
  return {
    id: uid('adv'),
    name: t('Nuovo avversario'),
    tier,
    type,
    description: '',
    motives: '',
    difficulty: s.difficulty,
    major: type === 'Minion' ? null : s.major,
    severe: type === 'Minion' ? null : s.severe,
    hp: type === 'Minion' ? 1 : type === 'Solo' ? 8 : 5,
    stress: type === 'Minion' ? 1 : 3,
    atk: s.atk,
    attackName: t('Attacco'),
    range: 'Melee',
    damage: type === 'Minion' ? '3' : s.damageLow,
    damageType: 'phy',
    experiences: [],
    features: [],
    source: 'custom',
  }
}

export function blankEnvironment(): EnvironmentTemplate {
  return {
    id: uid('env'),
    name: t('Nuovo ambiente'),
    tier: 1,
    type: 'Exploration',
    description: '',
    impulses: '',
    difficulty: 12,
    potentialAdversaries: '',
    features: [],
    source: 'custom',
  }
}

/** Aggiunge un oggetto all'inventario di un PG (i consumabili si impilano fino a 5). */
export function giveItem(pc: PC, entry: Pick<LootEntry, 'kind' | 'name' | 'text'>): Partial<PC> {
  const existing = pc.items.find((i) => i.kind === entry.kind && i.name === entry.name)
  if (existing) {
    const max = entry.kind === 'consumable' ? MAX_CONSUMABLE_STACK : 99
    return { items: pc.items.map((i) => (i === existing ? { ...i, quantity: Math.min(max, i.quantity + 1) } : i)) }
  }
  return { items: [...pc.items, { id: uid('item'), kind: entry.kind, name: entry.name, text: entry.text, quantity: 1 }] }
}

export function blankFrame(): CampaignFrame {
  return {
    id: uid('frame'),
    name: 'Nuovo modello',
    tagline: '',
    designers: '',
    complexity: 1,
    toneFeel: [],
    themes: [],
    touchstones: [],
    sections: {},
    sessionZeroQuestions: [],
    source: 'custom',
  }
}
