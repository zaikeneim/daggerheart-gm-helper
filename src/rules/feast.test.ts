import { expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { applyPcEvent } from './effects.ts'
import { beastYield, cancelFeast, consumeFeast, cookFeast, emptyFeast, feastRestPreflight, gatherSpice, ingredientProblem, startFeast, type FeastIngredient, type FeastState } from './feast.ts'
const p = () => ({ ...newPc(), id: 'p', name: 'Cuoco inventato', traits: { agility: 3, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, hope: 3, hpMarked: 3, stressMarked: 3 })
const ingredient = (patch: Partial<FeastIngredient> = {}): FeastIngredient => ({ id: 'i', ownerId: 'p', name: 'Ingrediente inventato', quantity: 2, flavors: { sweet: 3 }, ...patch })
const stock = (i = ingredient()): FeastState => ({ ...emptyFeast(), enabled: true, ingredients: [i] })
const begin = (s = stock()) => startFeast(s, [p()], 'm', 'Ricetta inventata', 'Cuocere sul fuoco', ['p'], { i: 1 }).state!
it('modulo spento non prepara pasti né modifica il riposo', () => {
  expect(startFeast({ ...stock(), enabled: false }, [p()], 'm', 'Nome', 'Metodo', ['p'], { i: 1 }).state).toBeUndefined()
  const original = p()
  expect(feastRestPreflight(emptyFeast(), [original], ['p'], { p: [{ key: 'wounds' }] }, false).pcs![0]).toBe(original)
})
it('valida profilo, intensità e quantità senza catalogo protetto', () => {
  expect(ingredientProblem(ingredient())).toBeNull()
  expect(ingredientProblem(ingredient({ flavors: { sweet: 4 } }))).not.toBeNull()
  expect(ingredientProblem(ingredient({ flavors: { sweet: 1, salty: 1, bitter: 1, weird: 1 } }))).not.toBeNull()
})
it('resa delle bestie non inventa una risposta per 11 PF', () => {
  expect([4, 5, 7, 8, 10, 11, 12].map(beastYield)).toEqual([1, 2, 2, 3, 3, null, 4])
})
it('spezie pagano Speranza e un solo uso per riposo; valore non valido non tira', () => {
  const s = stock(), rng = vi.fn(), first = gatherSpice(p(), s, 'spice', 12)
  expect(first.pc!.hope).toBe(2); expect(first.state!.ingredients.at(-1)!.flavors).toEqual({ weird: 1 })
  expect(gatherSpice(first.pc!, first.state!, 'again', 1).pc).toBeUndefined()
  expect(gatherSpice(applyPcEvent(first.pc!, 'shortRest'), first.state!, 'again', 1).pc).toBeDefined()
  expect(gatherSpice(p(), s, 'bad', 13, rng).pc).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
})
it('ingredienti di un altro PG o oltre il tratto più alto non sono spendibili', () => {
  expect(startFeast(stock(ingredient({ ownerId: 'other' })), [p()], 'm', 'Nome', 'Metodo', ['p'], { i: 1 }).state).toBeUndefined()
  expect(startFeast(stock(ingredient({ quantity: 9 })), [p()], 'm', 'Nome', 'Metodo', ['p'], { i: 4 }).state).toBeUndefined()
})
it('impegna ingredienti senza recuperi e annullando restituisce soltanto le porzioni usate', () => {
  const s = stock(), cooking = begin(s)
  expect(cooking.ingredients[0].quantity).toBe(1); expect(s.ingredients[0].quantity).toBe(2)
  expect(cancelFeast(cooking).ingredients[0].quantity).toBe(2)
  expect(startFeast(cooking, [p()], 'm2', 'Nome', 'Metodo', ['p'], { i: 1 }).state).toBeUndefined()
})
it('tre risultati uguali valgono una volta sola, non tre volte', () => {
  const cooked = cookFeast(begin(), [3, 3, 3]).state!
  expect(cooked.meal).toMatchObject({ value: 3, groups: [3], phase: 'served' })
})
it('lo stesso risultato in round diversi produce gruppi distinti', () => {
  const first = cookFeast(begin(stock(ingredient({ flavors: { sweet: 3, salty: 2 } }))), [2, 2, 1, 3, 4]).state!
  const second = cookFeast(first, [2, 2, 1]).state!
  expect(second.meal!.groups).toEqual([2, 2]); expect(second.meal!.value).toBe(4)
})
it('senza gruppi devi scegliere un dado o un gettone; dati errati non avanzano', () => {
  const first = cookFeast(begin(), [1, 2, 3]).state!, rng = vi.fn()
  expect(first.meal!.phase).toBe('discard')
  expect(cookFeast(first, undefined, undefined, false, rng).state).toBeUndefined()
  expect(cookFeast(first, undefined, undefined, true, rng).state).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
  expect(cookFeast(first, [2, 2], first.meal!.dice[0].id).state!.meal!.value).toBe(2)
})
it('ogni commensale riceve il valore intero e la conferma ripetuta è rifiutata', () => {
  const cooked = cookFeast(begin(), [3, 3, 3]).state!, pcs = [p(), { ...p(), id: 'q' }]
  const result = consumeFeast(cooked, pcs, { p: { hp: 3, stress: 0, hope: 0 }, q: { hp: 0, stress: 3, hope: 0 } })
  expect(result.pcs!.map((p) => [p.hpMarked, p.stressMarked])).toEqual([[0, 3], [3, 0]])
  expect(result.state!.recipes).toHaveLength(1)
  expect(consumeFeast(result.state!, result.pcs!, { p: { hp: 3, stress: 0, hope: 0 } }).pcs).toBeUndefined()
})
it('valori e commensali invalidi non consumano il piatto', () => {
  const s = cookFeast(begin(), [3, 3, 3]).state!
  expect(consumeFeast(s, [p()], { p: { hp: 2, stress: 2, hope: 0 } }).pcs).toBeUndefined()
  expect(consumeFeast(s, [p()], { missing: { hp: 1, stress: 0, hope: 0 } }).pcs).toBeUndefined()
  expect(s.meal!.phase).toBe('served')
})
it('ricetta nota assegna i gettoni di rango e permette di conservare i dadi', () => {
  const served = cookFeast(begin(), [3, 3, 3]).state!, known = consumeFeast(served, [p()], { p: { hp: 3, stress: 0, hope: 0 } }).state!
  const second = startFeast(known, [p()], 'm2', 'Altra ricetta', 'Metodo', ['p'], { i: 1 }).state!
  expect(second.meal!.tokens).toBe(1)
  const noMatch = cookFeast(second, [1, 2, 3]).state!, again = cookFeast(noMatch, [2, 2, 2], undefined, true).state!
  expect(again.meal!.tokens).toBe(0); expect(again.meal!.value).toBe(2)
})
it('ristorante paga ogni recupero, fino a due, senza rendere obbligatorio il pasto', () => {
  const rich = { ...p(), gold: { handfuls: 2, bags: 0, chests: 0 } }, moves = { p: [{ key: 'wounds' as const }, { key: 'stress' as const }] }
  expect(feastRestPreflight(stock(), [rich], ['p'], moves, false).pcs).toBeUndefined()
  expect(feastRestPreflight(stock(), [rich], ['p'], moves, true).pcs![0].gold.handfuls).toBe(0)
  expect(feastRestPreflight(stock(), [{ ...rich, gold: { handfuls: 1, bags: 0, chests: 0 } }], ['p'], moves, true).pcs).toBeUndefined()
})
it('ogni cuoco deve spendere la mossa nel riposo che consuma il pasto', () => {
  const s = cookFeast(begin(), [3, 3, 3]).state!
  expect(feastRestPreflight(s, [p()], ['p'], { p: [{ key: 'armor' }] }, false).pcs).toBeUndefined()
  expect(feastRestPreflight(s, [p()], ['p'], { p: [{ key: 'feast' }] }, false).pcs).toBeDefined()
})
it('ingredienti speciali: tratto al prossimo riposo e restrizione Stress', () => {
  const s = cookFeast(begin(stock(ingredient({ flavors: { weird: 3 }, special: { trait: 'agility', spicy: true } }))), [8, 8, 8]).state!
  expect(consumeFeast(s, [p()], { p: { hp: 0, stress: 1, hope: 0 } }).pcs).toBeUndefined()
  const result = consumeFeast(s, [p()], { p: { hp: 3, stress: 0, hope: 0 } })
  expect(pcStatsForTest(result.pcs![0])).toBe(4)
  expect(pcStatsForTest(applyPcEvent(result.pcs![0], 'shortRest'))).toBe(3)
})
import { pcStats } from './equipment.ts'
const pcStatsForTest = (pc: ReturnType<typeof p>) => pcStats(pc).traits.agility
it('scartando fino a un solo dado la cottura termina senza un tiro superfluo', () => {
  const first = cookFeast(begin(stock(ingredient({ flavors: { sweet: 2 } }))), [1, 2]).state!, rng = vi.fn(() => 0)
  const next = cookFeast(first, undefined, first.meal!.dice[0].id, false, rng)
  expect(next.state!.meal!.phase).toBe('served'); expect(rng).not.toHaveBeenCalled()
})
it('l’ingrediente Ultima Goccia tira anche quando si inizia con un solo dado', () => {
  const s = begin(stock(ingredient({ flavors: { sweet: 1 }, special: { lastDie: true } })))
  expect(cookFeast(s, [4]).state?.meal?.value).toBe(4)
})
it('Ultima Goccia rilancia l’ultimo dado rimasto dopo un gruppo, non riusa il vecchio risultato', () => {
  const s = begin(stock(ingredient({ special: { lastDie: true } }))), rng = vi.fn(() => 0.99)
  expect(cookFeast(s, [2, 2, 1], undefined, false, rng).state!.meal!.value).toBe(6)
  expect(rng).toHaveBeenCalledTimes(1)
})
