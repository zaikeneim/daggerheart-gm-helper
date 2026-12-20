import { expect, it } from 'vitest'
import type { PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { acquireVitality, BOOST_MANUAL, VITALITY_RECEIPT } from './coreDomainCards.ts'
import { pcStats } from './equipment.ts'
import { moveDomainCard } from './domainCardMoves.ts'
import { buildSheetFile, readSheetFile, withFreshIds } from './pcSheet.ts'

const card = (name = 'Armatura Rinforzata', level = 4): PcDomainCard => ({ id: 'card', card: { id: 'raw', name, domain: 'Blade', level, type: 'Ability', recallCost: 0, text: '', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 })
const pc = (): PC => ({ ...newPc(), id: 'p', armor: { id: 'a', name: 'Armatura inventata', baseMajor: 5, baseSevere: 10, baseScore: 3, feature: '', tier: 1, source: 'custom' }, domainCards: [card()] })

it('Armatura Rinforzata IT/EN richiede dotazione e armatura e non si cumula con copie', () => {
  const p = pc(), baseline = pcStats({ ...p, domainCards: [] })
  for (const name of ['Armatura Rinforzata', 'Fortified Armor']) expect(pcStats({ ...p, domainCards: [card(name), { ...card(name), id: 'copy' }] })).toMatchObject({ major: baseline.major + 2, severe: baseline.severe + 2 })
  for (const d of [{ ...card(), inLoadout: false }, { ...card(), exhausted: true }, { ...card(), permanentVault: true }, card('Fortified Armor', 5)]) expect(pcStats({ ...p, domainCards: [d] }).major).toBe(baseline.major)
  expect(pcStats({ ...p, armor: null }).major).toBe(pcStats({ ...p, armor: null, domainCards: [] }).major)
})
it('Armatura Rinforzata evita il doppio conteggio degli effetti collegati e consente opt-out dei valori manuali', () => {
  const p = pc(), baseline = pcStats({ ...p, domainCards: [] })
  expect(pcStats({ ...p, effects: [{ id: 'manual', cardId: 'card', name: 'Bonus già conteggiato', source: 'GM', expires: 'manual', conditions: [], modifiers: { major: 2, severe: 2 } }] }).major).toBe(baseline.major + 2)
  expect(pcStats({ ...p, resources: [{ id: BOOST_MANUAL, name: 'Già incluso', source: 'GM', current: 1, max: 1, refresh: 'manual' }] }).major).toBe(baseline.major)
})
it('Vitalità applica due benefici distinti e ritira atomicamente senza finanziare duplicati', () => {
  const p = { ...pc(), domainCards: [card('Vitalità', 5)] }, baseline = pcStats(p)
  expect(acquireVitality(p, 'card', ['hp', 'hp'], true).pc).toBeUndefined()
  expect(acquireVitality(p, 'card', ['hp', 'stress'], false).pc).toBeUndefined()
  const done = acquireVitality(p, 'card', ['hp', 'thresholds'], true).pc!
  expect(done.hpMax).toBe(p.hpMax + 1); expect(done.stressMax).toBe(p.stressMax)
  expect(done.domainCards[0]).toMatchObject({ permanentVault: true, inLoadout: false })
  expect(pcStats(done).major).toBe(baseline.major + 2)
  expect(acquireVitality(done, 'card', ['stress', 'thresholds'], true).pc).toBeUndefined()
  expect(moveDomainCard(done, { kind: 'free', cardId: 'card', context: 'gm' }).pc).toBeUndefined()
  expect(p.resources?.some((r) => r.id === VITALITY_RECEIPT)).not.toBe(true)
})
it('Vitalità conserva benefici e provenienza in JSON completo, condivisibile, pulito e copia', () => {
  const p = { ...pc(), domainCards: [card('Vitality', 5)] }, done = acquireVitality(p, 'card', ['stress', 'thresholds'], true).pc!
  for (const mode of ['complete', 'shareable'] as const) for (const clean of [false, true]) {
    const read = readSheetFile(buildSheetFile([done], { mode, clean, includeNotes: true })).pcs[0]
    for (const candidate of [read, withFreshIds(read)]) {
      expect(candidate.stressMax).toBe(p.stressMax + 1)
      expect(pcStats(candidate).major).toBe(pcStats(p).major + 2)
      expect(candidate.resources?.some((r) => r.id === VITALITY_RECEIPT)).toBe(true)
      expect(candidate.domainCards[0].permanentVault).toBe(true)
    }
  }
})
it('Vitalità già applicata manualmente registra soltanto scelte e ritiro', () => {
  const p = { ...pc(), domainCards: [card('Vitalità', 5)] }, done = acquireVitality(p, 'card', ['hp', 'thresholds'], true, true).pc!
  expect(done.hpMax).toBe(p.hpMax); expect(pcStats(done).major).toBe(pcStats(p).major)
  expect(done.resources?.find((r) => r.id === VITALITY_RECEIPT)?.name).toContain('già applicati')
})

const domainCard = (id: string, name: string, domain: string, level: number, inLoadout = true): PcDomainCard => ({ id, card: { id: `raw-${id}`, name, domain, level, type: 'Ability', recallCost: 0, text: '', source: 'custom' }, inLoadout, exhausted: false, tokens: 0 })
it('Padronanza della Lama: +2 attacco e +4 Grave solo con 4 carte delle Lame in dotazione', () => {
  const others = ['a', 'b', 'c'].map((id) => domainCard(id, `Carta inventata ${id}`, 'Blade', 1))
  const base = { ...pc(), domainCards: [] as PcDomainCard[] }, plain = pcStats(base)
  const ready = pcStats({ ...base, domainCards: [domainCard('m', 'Padronanza della Lama', 'Blade', 7), ...others] })
  expect(ready).toMatchObject({ attackBonus: plain.attackBonus + 2, severe: plain.severe + 4, major: plain.major })
  // tre carte del dominio, o la Padronanza in riserva: nessun bonus
  expect(pcStats({ ...base, domainCards: [domainCard('m', 'Blade-Touched', 'Blade', 7), ...others.slice(1)] }).severe).toBe(plain.severe)
  expect(pcStats({ ...base, domainCards: [domainCard('m', 'Padronanza della Lama', 'Blade', 7, false), ...others, domainCard('d', 'Carta inventata d', 'Blade', 1)] }).severe).toBe(plain.severe)
})
it('Padronanze dell’Arcano, delle Ossa, dello Splendore e del Valore; esclusione del bonus già incluso a mano', () => {
  const four = (name: string, domain: string) => [domainCard('m', name, domain, 7), ...['a', 'b', 'c'].map((id) => domainCard(id, `Carta ${id}`, domain, 2))]
  const base = { ...pc(), domainCards: [] as PcDomainCard[] }, plain = pcStats(base)
  expect(pcStats({ ...base, domainCards: four('Padronanza dell’Arcano', 'Arcana') }).spellcastBonus).toBe(plain.spellcastBonus + 1)
  expect(pcStats({ ...base, domainCards: four('Padronanza delle Ossa', 'Bone') }).traits.agility).toBe(plain.traits.agility + 1)
  expect(pcStats({ ...base, domainCards: four('Padronanza dello Splendore', 'Splendor') }).severe).toBe(plain.severe + 3)
  const valor = { ...base, domainCards: four('Padronanza del Valore', 'Valor') }
  expect(pcStats(valor).armorScore).toBe(plain.armorScore + 1)
  const manual = moveDomainCard(valor, { kind: 'masteryManual', cardId: 'm', alreadyIncluded: true }).pc!
  expect(pcStats(manual).armorScore).toBe(plain.armorScore)
})
