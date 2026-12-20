import { expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { Armor, PC, PcDomainCard } from '../types.ts'
import { pcStats } from './equipment.ts'
import { effectiveLoadoutMax, loadoutCount } from './loadoutCapacity.ts'
import { moveDomainCard } from './domainCardMoves.ts'
import { acquireLevelCards } from './levelCards.ts'
import { buildSheetFile, readSheetFile } from './pcSheet.ts'
import { restoreReanimatedLoadout } from './reanimatedLoadout.ts'

const card = (id: string, name = 'Carta di prova', domain = 'Grace', level = 1): PcDomainCard => ({ id, card: { id: `raw-${id}`, name, domain, level, type: 'Ability', recallCost: 0, text: '', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 })
const hero = (): PC => ({ ...newPc(), name: 'Prova', level: 8, coreRules: 'automatic', proficiency: 4, spellcastTrait: 'knowledge', traits: { agility: 4, strength: 2, finesse: 1, instinct: 1, presence: 3, knowledge: 2 }, domainCards: [], items: [], effects: [], resources: [], armor: null })
const armor = (feature: string, baseMajor = 10, baseSevere = 31, baseScore = 5): Armor => ({ id: 'armor', name: 'Prova', tier: 4, feature, baseMajor, baseSevere, baseScore, source: 'custom' })

it('Famigerato è la sesta carta, non occupa capacità e non può essere riservata né scelta in uscita', () => {
  const infamous = card('infamous', 'Famigerato', 'Grace', 10)
  const pc = { ...hero(), level: 10, domainCards: [...Array.from({ length: 5 }, (_, i) => card(String(i))), { ...infamous, inLoadout: false }, { ...card('new'), inLoadout: false }] }
  const recalled = moveDomainCard(pc, { kind: 'recall', cardId: 'infamous' }).pc!
  expect(recalled.domainCards.filter((c) => c.inLoadout)).toHaveLength(6)
  expect(loadoutCount(recalled.domainCards)).toBe(5)
  expect(moveDomainCard(recalled, { kind: 'vault', cardId: 'infamous' }).problem).toContain('Famigerato')
  expect(moveDomainCard(recalled, { kind: 'free', cardId: 'new', replaceId: 'infamous', context: 'rest' }).pc).toBeUndefined()
  const acquired = acquireLevelCards({ ...pc, domainCards: pc.domainCards.slice(0, 5) }, [{ id: 'slot', level: 10, maxLevel: 10, domains: [{ name: 'Grace', maxLevel: 10 }] }], [infamous.card.id], [infamous.card], () => 'acquired')
  expect(acquired.domainCards.at(-1)?.inLoadout).toBe(true)
})

it('le formule HF seguono i tratti effettivi e il rango, conservando i valori base', () => {
  const robes = { ...hero(), armor: armor('Incantate: formula verificata') }
  expect(pcStats(robes)).toMatchObject({ major: 20, severe: 41 })
  expect(pcStats({ ...robes, effects: [{ id: 'trait', name: 'Conoscenza', source: 'GM', expires: 'scene', conditions: [], modifiers: { traits: { knowledge: 1 } } }] })).toMatchObject({ major: 21, severe: 42 })
  expect(robes.armor.baseMajor).toBe(10)
  expect(pcStats({ ...hero(), armor: armor('Magnifico: formula verificata', 11, 27, 2) }).armorScore).toBe(5)
  const attuned = { ...hero(), armor: armor('Armonizzato: formula verificata', 12, 39, 7) }
  expect(pcStats(attuned)).toMatchObject({ major: 24, severe: 51 })
  expect(effectiveLoadoutMax(attuned)).toEqual({ max: 4 })
  expect(effectiveLoadoutMax({ ...attuned, reanimatedLoadoutMax: 1 })).toEqual({ max: 0 })
  const restored = restoreReanimatedLoadout({ ...attuned, hf: { transformation: 'reanimated' }, reanimatedLoadoutMax: 3 }, 2).pc!
  expect(restored.reanimatedLoadoutMax).toBe(5)
  expect(effectiveLoadoutMax(restored).max).toBe(4)
})

it('A Petto Nudo e Intoccabile seguono i tratti; equipaggiare armatura toglie soltanto la base alternativa', () => {
  const pc = { ...hero(), domainCards: [card('bare', 'A Petto Nudo', 'Valor'), card('untouchable', 'Intoccabile', 'Bone')] }
  const stats = pcStats(pc)
  expect(stats).toMatchObject({ armorScore: 5, major: 23, severe: 46 })
  expect(stats.evasion).toBe(pcStats(hero()).evasion + 2)
  expect(pcStats({ ...pc, armor: armor('', 10, 30, 4) })).toMatchObject({ armorScore: 4, major: 18, severe: 38 })
  expect(pcStats({ ...pc, coreRules: 'manual' })).toMatchObject({ armorScore: 0, major: 8, severe: 16 })
})

it('Segreti conserva benefici e ritiro negli export; un secondo comando non li duplica', () => {
  const pc = { ...hero(), level: 9, experiences: [{ name: 'Esploratore', bonus: 2 }], domainCards: [card('secrets', 'Segreti del Mestiere', 'Grace', 9)] }
  const move = { kind: 'professionSecrets' as const, cardId: 'secrets', selections: [{ experienceIndex: 0, bonus: 3 as const }], confirmed: true }
  const next = moveDomainCard(pc, move).pc!
  expect(next.experiences[0].bonus).toBe(5)
  for (const mode of ['complete', 'shareable'] as const) for (const clean of [false, true]) {
    const read = readSheetFile(buildSheetFile([next], { mode, clean, includeNotes: true })).pcs[0]
    expect(read.experiences[0].bonus).toBe(5)
    expect(read.domainCards[0].permanentVault).toBe(true)
    expect(moveDomainCard(read, move).pc).toBeUndefined()
  }
})
