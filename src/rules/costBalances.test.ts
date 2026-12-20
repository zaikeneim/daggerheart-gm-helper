import { expect, it } from 'vitest'
import type { PC, PcResource } from '../types.ts'
import { newPc } from '../store/core.ts'
import { spendPcCosts } from './effects.ts'

const resource = (id = 'r', current = 2): PcResource => ({ id, name: `Risorsa ${id} inventata`, source: 'custom', max: 3, current, refresh: 'manual' })
const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), hope: 3, stressMarked: 1, stressMax: 5, armorMarked: 1, resources: [resource()], ...patch })

it.each([Number.NaN, Number.POSITIVE_INFINITY, -1, 1.5])('Speranza non spendibile %s non finanzia un costo', (hope) => {
  const owner = pc({ hope }), before = structuredClone(owner)
  expect(spendPcCosts(owner, { hope: 1 }, 4).pc).toBeUndefined(); expect(owner).toEqual(before)
})
it.each([Number.NaN, Number.POSITIVE_INFINITY, -1, 0.5])('Stress segnato non valido %s non crea caselle libere', (stressMarked) => {
  expect(spendPcCosts(pc({ stressMarked }), { stress: 1 }, 4).pc).toBeUndefined()
})
it.each([Number.NaN, Number.POSITIVE_INFINITY, -1, 5.5])('massimo Stress non valido %s non finanzia un costo', (stressMax) => {
  expect(spendPcCosts(pc({ stressMax }), { stress: 1 }, 4).pc).toBeUndefined()
})
it('Armatura richiede caselle e punteggio interi non negativi', () => {
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -1, 1.5]) {
    expect(spendPcCosts(pc({ armorMarked: bad }), { armor: 1 }, 4).pc).toBeUndefined()
    expect(spendPcCosts(pc(), { armor: 1 }, bad).pc).toBeUndefined()
  }
})
it.each([Number.NaN, Number.POSITIVE_INFINITY, -1, 1.5])('risorsa non valida %s non finanzia il costo composto', (current) => {
  const owner = pc({ resources: [resource('r', current)] }), before = structuredClone(owner)
  expect(spendPcCosts(owner, { hope: 1, stress: 1, armor: 1, resources: { r: 1 } }, 4).pc).toBeUndefined(); expect(owner).toEqual(before)
})
it('non interpreta stringhe numeriche o altre stringhe come riserve', () => {
  for (const raw of ['2', 'dato inventato non numerico']) {
    const bad = raw as unknown as number
    expect(spendPcCosts(pc({ hope: bad }), { hope: 1 }, 4).pc).toBeUndefined()
    expect(spendPcCosts(pc({ resources: [resource('r', bad)] }), { resources: { r: 1 } }, 4).pc).toBeUndefined()
  }
})
it('non altera riserve estranee al costo né risorse non coinvolte', () => {
  const raw = 'dato inventato non numerico' as unknown as number
  const owner = pc({ hope: raw, armorMarked: raw, resources: [resource('unused', raw)] })
  const out = spendPcCosts(owner, { stress: 1 }, 4).pc!
  expect(out.stressMarked).toBe(2); expect(out.hope).toBe(raw); expect(out.armorMarked).toBe(raw); expect(out.resources).toEqual(owner.resources)
})
it('costo vuoto o zero non normalizza o corrompe riserve non usate', () => {
  const raw = 'dato inventato non numerico' as unknown as number
  const owner = pc({ hope: raw, stressMarked: raw, armorMarked: raw, resources: [resource('r', raw)] })
  expect(spendPcCosts(owner, {}, Number.NaN).pc).toEqual(owner)
  expect(spendPcCosts(owner, { hope: 0, stress: 0, armor: 0, resources: { r: 0 } }, Number.NaN).pc).toEqual(owner)
})
it('due risorse con lo stesso ID non vengono entrambe addebitate', () => {
  const owner = pc({ resources: [resource(), resource()] }), before = structuredClone(owner)
  expect(spendPcCosts(owner, { resources: { r: 1 } }, 4).pc).toBeUndefined(); expect(owner).toEqual(before)
})
it('nomi ereditati dal prototipo non diventano costi impliciti', () => {
  const owner = pc({ resources: [resource('constructor'), resource('__proto__'), resource('r')] })
  const free = spendPcCosts(owner, { resources: {} }, 4).pc!
  expect(free.resources).toEqual(owner.resources)
  const paid = spendPcCosts(owner, { resources: { r: 1 } }, 4).pc!
  expect(paid.resources!.map((r) => r.current)).toEqual([2, 2, 1])
})
it('un ID speciale esplicitamente richiesto viene pagato senza modificare prototipi', () => {
  const owner = pc({ resources: [resource('__proto__')] })
  const out = spendPcCosts(owner, { resources: { ['__proto__']: 1 } }, 4).pc!
  expect(out.resources![0].current).toBe(1); expect(Object.getPrototypeOf(out)).toBe(Object.prototype)
})
it('i costi validi restano atomici, le altre proprietà e l’originale restano intatti', () => {
  const owner = pc(), before = structuredClone(owner)
  const out = spendPcCosts(owner, { hope: 1, stress: 1, armor: 1, resources: { r: 1 } }, 4).pc!
  expect(out).toEqual({ ...before, hope: 2, stressMarked: 2, armorMarked: 2, resources: [{ ...resource(), current: 1 }] }); expect(owner).toEqual(before)
  expect(spendPcCosts(owner, { hope: 1, resources: { r: 3 } }, 4).pc).toBeUndefined(); expect(owner).toEqual(before)
})
it('risorsa mancante e costo non valido conservano gli errori prima del pagamento', () => {
  const owner = pc()
  expect(spendPcCosts(owner, { resources: { missing: 1 } }, 4).problem).toContain('Risorsa insufficiente')
  expect(spendPcCosts(owner, { resources: { missing: 0 } }, 4).problem).toContain('Risorsa insufficiente')
  expect(spendPcCosts(owner, { hope: Number.NaN }, 4).problem).toBe('Costo non valido.')
})
