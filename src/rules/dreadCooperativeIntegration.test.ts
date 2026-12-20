import { expect, it, vi } from 'vitest'
import type { AdversaryInstance, PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { DREAD_ADVANCED_CARDS, type DreadAdvancedMechanic } from './dreadCatalog.ts'
import { activateDreadState, dreadStateActive } from './dreadStates.ts'
import { combinedDamage, prepareCooperation, settleCooperation, type CooperationMode, type CooperationRequest } from './cooperation.ts'
import { blankAdversary } from '../store/factories.ts'

const card = (key: DreadAdvancedMechanic): PcDomainCard => {
  const m = DREAD_ADVANCED_CARDS[key]
  return { id: key, card: { id: key, name: m.name, domain: 'Dread', level: m.level, type: m.type, recallCost: m.recall, text: '', source: 'custom' }, mechanic: key, inLoadout: true, exhausted: false, tokens: 0 }
}
const hero = (id: string, cards: DreadAdvancedMechanic[] = []): PC => ({ ...newPc(), id, name: id, coreRules: 'manual', hope: 6, stressMax: 6, domainCards: cards.map(card) })
const mastery = (id = 'p') => hero(id, ['dread-dread-mastery', 'dread-liminal-veil', 'dread-dark-army', 'dread-dread-avatar'])
const request = (mode: CooperationMode = 'tag'): CooperationRequest => ({ id: 'cooperation', mode, difficulty: 18, confirmed: true, actors: ['p', 'q'].map((id) => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, classAdvantage: false, table: { hope: 8, fear: 6 }, helpValue: 1 })) })
const enemy = (stressMarked = 4): AdversaryInstance => ({ id: 'a', label: 'Minaccia', template: { ...blankAdversary(), stress: 4 }, hpMarked: 0, stressMarked, defeated: false, conditions: [], tokens: 0, notes: '', acted: false })

it.each([0, 1])('Padronanza del partecipante %s aggiunge la Paura e consuma solo il suo uso', (index) => {
  const pcs = [mastery('p'), mastery('q')], req = request(), rng = vi.fn(() => 0)
  req.actors[index].useMasteryBonus = true
  const ready = prepareCooperation(pcs, req, rng, undefined, undefined, 4)
  expect(ready.problem).toBeUndefined()
  expect(ready.draft?.rolls[index].total).toBe(20)
  expect(ready.draft?.pcs[index].resources?.find((r) => r.id === 'dread:states:use:dread-dread-mastery')?.current).toBe(0)
  expect(ready.draft?.pcs[1 - index].resources?.some((r) => r.id === 'dread:states:use:dread-dread-mastery')).not.toBe(true)
  expect(pcs[index].resources).toBeUndefined()
})

it('Padronanza non si applica al dado Aiuto né alle reazioni di Gruppo', () => {
  const pcs = [mastery('p'), mastery('q')], rng = vi.fn(() => 0)
  for (const mode of ['help', 'group'] as const) {
    const req = request(mode); req.actors[1].useMasteryBonus = true
    expect(prepareCooperation(pcs, req, rng, undefined, undefined, 4).draft).toBeUndefined()
  }
  expect(rng).not.toHaveBeenCalled()
})

it('Padronanza esaurita o priva di quattro carte rifiuta prima del primo dado', () => {
  const req = request(), rng = vi.fn(() => 0), p = mastery()
  req.actors[0].useMasteryBonus = true
  for (const bad of [{ ...p, domainCards: p.domainCards.slice(0, 3) }, { ...p, resources: [{ id: 'dread:states:use:dread-dread-mastery', name: 'Uso', source: 'Carta dominio', max: 1, current: 0, refresh: 'rest' as const }] }]) {
    expect(prepareCooperation([bad, hero('q')], req, rng, undefined, undefined, 4).draft).toBeUndefined()
  }
  expect(rng).not.toHaveBeenCalled()
})

it('Avatar paga prima delle Esperienze; un premio successivo non finanzia il costo', () => {
  const p = { ...hero('p', ['dread-dread-avatar']), hope: 1, experiences: [{ name: 'Esperienza', bonus: 2 }] }
  const active = activateDreadState([p], [p], p.id, 'dread-dread-avatar', { confirmed: true, fear: 2 }).pcs![0]
  const req = request('help'); req.actors[0].experiences = [0]
  const rng = vi.fn(() => 0)
  expect(prepareCooperation([active, hero('q')], req, rng).draft).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
  expect(dreadStateActive(active, 'dread-dread-avatar')).toBe(true)
})

it('un cambio della Paura dopo la preparazione invalida il bonus', () => {
  const pcs = [mastery(), hero('q')], req = request(); req.actors[0].useMasteryBonus = true
  const draft = prepareCooperation(pcs, req, () => 0, undefined, undefined, 4).draft!
  expect(settleCooperation(draft, pcs, 0, () => 0, {}, undefined, undefined, 5).pcs).toBeUndefined()
})

it('Avatar e Tormento appartengono al contributo corretto, prima della somma e delle resistenze', () => {
  const p = hero('p', ['dread-dread-avatar', 'dread-invoke-torment']), q = hero('q')
  const active = activateDreadState([p], [p], p.id, 'dread-dread-avatar', { fear: 2, confirmed: true }).pcs![0]
  const result = combinedDamage(['10', '20'], false, 'phy', () => 0, [active, q], undefined, { fear: 2, target: enemy() })
  expect(result?.rolls.map((r) => r!.total)).toEqual([12, 20])
  expect(result?.total).toBe(44)
  expect(result?.avatarDice).toEqual([2, 0])
  expect(result?.dreadMultipliers).toEqual([2, 1])
  expect(combinedDamage(['10', '20'], false, 'phy', () => 0, [active, q], undefined, { fear: 2, target: enemy(3) })?.total).toBe(32)
})

it('il critico include il massimo dei d6 di Avatar una volta, senza bonus al compagno', () => {
  const p = hero('p', ['dread-dread-avatar']), active = activateDreadState([p], [p], p.id, 'dread-dread-avatar', { fear: 2, confirmed: true }).pcs![0]
  const result = combinedDamage(['d8', 'd8'], true, 'mag', () => 0, [hero('q'), active], undefined, { fear: 2 })
  expect(result?.rolls.map((r) => r!.bonusFromCrit)).toEqual([8, 20])
  expect(result?.rolls.map((r) => r!.total)).toEqual([9, 23])
  expect(result?.total).toBe(32)
})

it('Paura o stati corrotti non consumano RNG dei danni', () => {
  const rng = vi.fn(() => 0), p = hero('p'), q = hero('q')
  expect(combinedDamage(['d8', 'd8'], false, 'mag', rng, [p, q], undefined, { fear: 13 })).toBeNull()
  expect(rng).not.toHaveBeenCalled()
})

it.each([0, 1])('il successo condiviso con Paura permette a %s di pagare Padronanza una volta', (index) => {
  const pcs = [mastery('p'), mastery('q')], req = request()
  req.difficulty = 10; req.actors[0].table = { hope: 4, fear: 8 }
  const draft = prepareCooperation(pcs, req, () => 0).draft!
  const done = settleCooperation(draft, pcs, 0, () => 0, { suppressFearIds: [pcs[index].id] })
  expect(done.problem).toBeUndefined()
  expect(done.fear).toBe(1)
  expect(done.roll?.withHope).toBe(false)
  expect(done.pcs?.[index].stressMarked).toBe(2)
  expect(done.pcs?.[1 - index].stressMarked).toBe(0)
  expect(settleCooperation(draft, done.pcs!, 0, () => 0, { suppressFearIds: [pcs[index].id] }).pcs).toBeUndefined()
  expect(pcs[index].stressMarked).toBe(0)
})

it('Padronanza non impedisce Paura su un fallimento o sul tiro di un semplice aiutante', () => {
  const pcs = [mastery('p'), mastery('q')], req = request(), rng = vi.fn(() => 0)
  req.difficulty = 100; req.actors[0].table = { hope: 4, fear: 8 }
  const failed = prepareCooperation(pcs, req, rng).draft!
  expect(settleCooperation(failed, pcs, 0, rng, { suppressFearIds: ['p'] }).pcs).toBeUndefined()
  const helped = prepareCooperation(pcs, { ...req, mode: 'help', difficulty: 10 }, rng).draft!
  expect(settleCooperation(helped, pcs, 0, rng, { suppressFearIds: ['q'] }).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})

it('due possessori impediscono le rispettive Paure; una scelta duplicata non paga due volte', () => {
  const pcs = [mastery('p'), mastery('q')], req = request()
  req.difficulty = 10; req.actors[0].table = { hope: 4, fear: 8 }
  const draft = prepareCooperation(pcs, req, () => 0).draft!
  const done = settleCooperation(draft, pcs, 0, () => 0, { suppressFearIds: ['p', 'q'] })
  expect(done.fear).toBe(0)
  expect(done.pcs?.map((p) => p.stressMarked)).toEqual([2, 2])
  expect(settleCooperation(draft, pcs, 0, () => 0, { suppressFearIds: ['p', 'p'] }).pcs).toBeUndefined()
})
