import { expect, it } from 'vitest'
import { adversariesForPackage, HOME_BREW_FORMAT, homebrewDependencies, mergeHomebrewPackage, readHomebrewPackage, type HomebrewPackage } from './homebrewPackage.ts'
import { EMPTY_HOMEBREW } from '../rules/homebrew.ts'
import { blankAdversary } from '../store/factories.ts'
import type { AdversaryTemplate } from '../types.ts'
const pack = (): HomebrewPackage => ({ format: HOME_BREW_FORMAT, schemaVersion: 1, id: 'inventato', version: '1.0.0', author: 'Tavolo inventato', notes: 'Prova originale.', playtest: true, dependencies: [], domains: [{ id: 'custom-domain-luci', name: 'Luci inventate', description: 'Un dominio originale.' }], classes: [], cards: [{ id: 'custom-card', source: 'custom', name: 'Barlume inventato', domain: 'Luci inventate', level: 1, recallCost: 1, type: 'Spell', text: 'Un effetto originale.' }] })
it('pacchetto originale con versione e playtest, senza contenuti dei manuali', () => {
  const p = pack(), result = readHomebrewPackage(JSON.stringify(p))
  expect(result.pack).toEqual(p)
  p.cards[0].source = 'import'
  expect(readHomebrewPackage(JSON.stringify(p)).pack).toBeUndefined()
})
it('non accetta ID ufficiali mascherati come personalizzati, duplicati o valori non validi', () => {
  const p = pack(); p.cards[0].id = 'imp-ufficiale'
  expect(readHomebrewPackage(JSON.stringify(p)).pack).toBeUndefined()
  p.cards[0].id = 'custom-card'; p.cards.push({ ...p.cards[0] })
  expect(readHomebrewPackage(JSON.stringify(p)).pack).toBeUndefined()
  p.cards.pop(); p.cards[0].level = 0
  expect(readHomebrewPackage(JSON.stringify(p)).pack).toBeUndefined()
})
it('dipendenze controllate semanticamente, senza rete o pacchetti scaricati', () => {
  const p = { ...pack(), dependencies: [{ id: 'base', minVersion: '1.10.0' }] }
  expect(homebrewDependencies(p, [])).toEqual(['base ≥ 1.10.0'])
  const local = { id: 'base', version: '1.9.0', author: '', notes: '', playtest: false, dependencies: [] }
  expect(homebrewDependencies(p, [local])).toHaveLength(1)
  expect(homebrewDependencies(p, [{ ...local, version: '1.10.0' }])).toEqual([])
})
it('JSON, dimensione, versioni e dipendenze malformate vengono rifiutati', () => {
  expect(readHomebrewPackage('{').pack).toBeUndefined()
  expect(readHomebrewPackage(' '.repeat(2_000_001)).pack).toBeUndefined()
  expect(readHomebrewPackage(JSON.stringify({ ...pack(), version: 'latest' })).pack).toBeUndefined()
  expect(readHomebrewPackage(JSON.stringify({ ...pack(), dependencies: [{ id: 'inventato', minVersion: '1.0.0' }] })).pack).toBeUndefined()
})
it('costi negativi non diventano silenziosamente capacità gratuite durante l’import', () => {
  const p = pack()
  p.classes = [{ id: 'custom-x', name: 'Inventato', origin: 'Originale', domains: ['Sage', 'Grace'], evasion: 10, hp: 6, features: [], hopeFeature: { name: 'Capacità inventata', text: 'Testo originale', costs: { hope: -2 } }, subclasses: [], notes: '' }]
  expect(readHomebrewPackage(JSON.stringify(p)).pack).toBeUndefined()
})

// avversario inventato, creato dal tavolo
const orda = (): AdversaryTemplate => ({ ...blankAdversary(2, 'Horde'), id: 'adv-orda-inventata', name: 'Orda di vasi animati', homebrew: true, hordePerHp: 2, hordeDamage: '2d4+1', portraitKey: 'portrait:vasi', features: [{ name: 'Rotolare', kind: 'Action', text: 'Un effetto originale.', fearCost: 1, stressCost: 1 }] })
it('avversari homebrew nel pacchetto: senza ritratto né campi estranei, solo quelli del tavolo', () => {
  const custom = { ...orda(), id: 'adv-avventura', homebrew: undefined }, book = { ...orda(), id: 'imp-adv-x', source: 'import' as const }
  const list = adversariesForPackage([orda(), custom, book, { ...orda(), id: 'adv-strano', extra: 'non serve' } as AdversaryTemplate])
  expect(list.map((a) => a.id)).toEqual(['adv-orda-inventata', 'adv-strano'])
  expect(list.every((a) => a.portraitKey === undefined && !('extra' in a))).toBe(true)
  expect(list[0].features).toEqual(orda().features)
  const p = { ...pack(), adversaries: list }
  expect(readHomebrewPackage(JSON.stringify(p)).pack?.adversaries).toEqual(list)
  // i pacchetti precedenti, senza avversari, restano validi e invariati
  expect(readHomebrewPackage(JSON.stringify(pack())).pack).not.toHaveProperty('adversaries')
})
it('rifiuta avversari dei libri, non homebrew o con valori non validi', () => {
  const bad = (patch: Partial<AdversaryTemplate>) => readHomebrewPackage(JSON.stringify({ ...pack(), adversaries: [{ ...orda(), ...patch }] })).problem
  expect(bad({ source: 'import' })).toMatch(/avversari homebrew/)
  expect(bad({ homebrew: undefined })).toMatch(/avversari homebrew/)
  expect(bad({ id: 'imp-adv-1' })).toMatch(/avversari homebrew/)
  expect(bad({ tier: 5 as never })).toMatch(/avversari homebrew/)
  expect(bad({ type: 'Drago' as never })).toMatch(/avversari homebrew/)
  expect(bad({ hp: 0 })).toMatch(/avversari homebrew/)
  expect(bad({ features: [{ name: 'X', kind: 'Magia' as never, text: '' }] })).toMatch(/avversari homebrew/)
  expect(readHomebrewPackage(JSON.stringify({ ...pack(), adversaries: [orda(), orda()] })).problem).toMatch(/duplicati/)
})
it('installando il pacchetto gli avversari si aggiornano e il ritratto locale resta', () => {
  const pk = readHomebrewPackage(JSON.stringify({ ...pack(), adversaries: adversariesForPackage([{ ...orda(), hp: 9 }]) })).pack!
  const other = { ...orda(), id: 'adv-altro' }
  const merged = mergeHomebrewPackage({ homebrew: EMPTY_HOMEBREW, customClasses: [], domainCards: [], adversaries: [orda(), other] }, pk)
  expect(merged.adversaries?.map((a) => [a.id, a.hp, a.portraitKey])).toEqual([['adv-altro', 5, 'portrait:vasi'], ['adv-orda-inventata', 9, 'portrait:vasi']])
  // senza avversari nel pacchetto la libreria non viene toccata
  expect(mergeHomebrewPackage({ homebrew: EMPTY_HOMEBREW, customClasses: [], domainCards: [], adversaries: [other] }, pack())).not.toHaveProperty('adversaries')
})
