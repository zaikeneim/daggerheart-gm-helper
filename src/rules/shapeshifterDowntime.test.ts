import { expect, it, vi } from 'vitest'
import type { PrintedCard } from '../import/printedCards.ts'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { applyDowntimeMoves, targetsAlly, type DowntimeMove } from './downtime.ts'
import { currentAncestryKey, hasAncestryFeature, heritageOf } from './heritage.ts'
import { configureShapeshifter } from './shapeshifter.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 's', name: 'Mutaforma inventato', ancestry: 'Umano', community: 'Nomade', coreRules: 'automatic', level: 3, hpMax: 6, hpMarked: 4, stressMax: 6, stressMarked: 2, hope: 2, hf: { favor: 7, feedTokens: 4 }, ...patch })
const active = (patch: Partial<PC> = {}, feature: 0 | 1 = 1): PC => {
  const out = configureShapeshifter(hero(patch), feature)
  if (!out.pc) throw new Error(out.problem)
  return out.pc
}
const shape = (ancestry = 'Gigante', feature: 0 | 1 = 0): DowntimeMove => ({ key: 'shapeshift', shapeshift: { ancestry, feature } })

it('Cambiare Forma e prepararsi occupano le due mosse esistenti, con un solo delta ai massimi', () => {
  const pc = active(), outside = hero({ id: 'out', name: 'Assente inventato' }), rng = vi.fn(() => 0), before = structuredClone([pc, outside])
  const out = applyDowntimeMoves([pc, outside], ['s'], { s: [shape(), { key: 'prepare' }] }, 'short', {}, rng)
  expect(out.pcs?.[0]).toMatchObject({ ancestry: 'Gigante', hpMax: 7, hpMarked: 4, hope: 3, hf: { transformation: 'shapeshifter', shapeshifter: { feature: 0 }, favor: 7, feedTokens: 4 } })
  expect(hasAncestryFeature(out.pcs![0], 'Gigante', 0)).toBe(true)
  expect(hasAncestryFeature(out.pcs![0], 'Gigante', 1)).toBe(false)
  expect(out.pcs?.[1]).toBe(outside)
  expect(out.notes.filter((note) => note.includes('Cambiare Forma'))).toHaveLength(1)
  expect(rng).not.toHaveBeenCalled(); expect([pc, outside]).toEqual(before)
})

it('scegliere l’altro privilegio della stessa origine costa una mossa anche nel riposo lungo', () => {
  const pc = active({ ancestry: 'Gigante', hpMax: 7 }, 0), key = currentAncestryKey(pc)
  const out = applyDowntimeMoves([pc], ['s'], { s: [shape(key, 1), { key: 'prepare' }] }, 'long')
  expect(out.pcs?.[0]).toMatchObject({ ancestry: 'Gigante', hpMax: 6, hpMarked: 4, hope: 3, hf: { shapeshifter: { feature: 1 } } })
  expect(hasAncestryFeature(out.pcs![0], 'Gigante', 0)).toBe(false)
  expect(hasAncestryFeature(out.pcs![0], 'Gigante', 1)).toBe(true)
})

it('due cambi di forma consumano due mosse; il terzo fallisce prima di qualsiasi dado', () => {
  const pc = active(), rng = vi.fn(() => 0)
  const two = applyDowntimeMoves([pc], ['s'], { s: [shape('Gigante', 0), shape('Gigante', 1)] }, 'short', {}, rng)
  expect(two.pcs?.[0]).toMatchObject({ ancestry: 'Gigante', hpMax: 6, hf: { shapeshifter: { feature: 1 } } })
  expect(two.notes).toHaveLength(2)
  const three = applyDowntimeMoves([pc], ['s'], { s: [shape(), shape('Gigante', 1), shape('Umano', 0)] }, 'short', {}, rng)
  expect(three.pcs).toBeUndefined(); expect(three.problem).toContain('troppe mosse')
  expect(rng).not.toHaveBeenCalled()
})

it('payload mancanti, privilegi invalidi e origini sconosciute annullano anche cure precedenti prima del RNG', () => {
  const pc = active(), healer = hero({ id: 'h', name: 'Curatore inventato' }), rng = vi.fn(() => 0), before = structuredClone([healer, pc])
  const invalid: DowntimeMove[] = [{ key: 'shapeshift' }, shape('Origine non registrata inventata'), { key: 'shapeshift', shapeshift: { ancestry: 'Gigante', feature: 2 } } as unknown as DowntimeMove]
  for (const move of invalid) {
    const out = applyDowntimeMoves([healer, pc], ['h', 's'], { h: [{ key: 'wounds', targetId: 's' }], s: [move] }, 'short', {}, rng)
    expect(out.pcs).toBeUndefined(); expect(out.problem).toBeTruthy(); expect(out.notes).toEqual([])
  }
  expect(rng).not.toHaveBeenCalled(); expect([healer, pc]).toEqual(before)
})

it('la mossa è personale e richiede un Mutaforma vivo con una Maschera già valida', () => {
  const pc = active(), ally = hero({ id: 'ally' }), rng = vi.fn(() => 0)
  expect(targetsAlly('shapeshift')).toBe(false)
  expect(applyDowntimeMoves([pc, ally], ['s', 'ally'], { s: [{ ...shape(), targetId: 'ally' }] }, 'short', {}, rng).pcs).toBeUndefined()
  const invalid = [hero(), { ...pc, dead: true }, { ...pc, hf: { ...pc.hf, shapeshifter: undefined } }, { ...pc, hf: { ...pc.hf, shapeshifter: { ancestry: 'Gigante', feature: 0 as const } } }]
  for (const actor of invalid) expect(applyDowntimeMoves([actor], ['s'], { s: [shape()] }, 'short', {}, rng).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})

it('non aggiunge un divieto ai personaggi incoscienti che le altre mosse di riposo consentono', () => {
  const pc = active({ unconscious: true })
  const out = applyDowntimeMoves([pc], ['s'], { s: [shape()] }, 'short')
  expect(out.pcs?.[0]).toMatchObject({ ancestry: 'Gigante', unconscious: true })
})

it('una cura prima del cambio resta applicata: il nuovo corpo viene calcolato sul PG corrente', () => {
  const pc = active(), rng = vi.fn(() => 0)
  const out = applyDowntimeMoves([pc], ['s'], { s: [{ key: 'wounds', tableValue: 1 }, shape()] }, 'short', {}, rng)
  expect(out.pcs?.[0]).toMatchObject({ ancestry: 'Gigante', hpMax: 7, hpMarked: 1 })
  expect(pc.hpMarked).toBe(4); expect(pc.hpMax).toBe(6)
  expect(rng).not.toHaveBeenCalled()
})

it('la cura di un alleato che agisce prima non viene sovrascritta dalla Maschera prevalidata', () => {
  const healer = hero({ id: 'h', name: 'Curatore inventato' }), pc = active()
  const out = applyDowntimeMoves([healer, pc], ['h', 's'], { h: [{ key: 'wounds', targetId: 's', tableValue: 1 }], s: [shape()] }, 'short')
  expect(out.pcs?.[1]).toMatchObject({ ancestry: 'Gigante', hpMax: 7, hpMarked: 1 })
  expect(out.pcs?.[0]).toBe(healer)
})

it('cambiare forma prima di curarsi conserva entrambi gli effetti nello stesso budget', () => {
  const pc = active()
  const out = applyDowntimeMoves([pc], ['s'], { s: [shape(), { key: 'wounds', tableValue: 1 }] }, 'short')
  expect(out.pcs?.[0]).toMatchObject({ ancestry: 'Gigante', hpMax: 7, hpMarked: 1 })
})

it('le origini importate sono passate solo nell’ottavo argomento e mantengono i due privilegi originali', () => {
  const pc = active(), imported: PrintedCard = { code: 9001, kind: 'ancestry', name: 'Origine importata inventata', title: 'Origine importata inventata', description: 'Descrizione originale', features: [{ name: 'Primo inventato', text: 'Privilegio originale uno.' }, { name: 'Secondo inventato', text: 'Privilegio originale due.' }], text: 'Contenuto originale inventato.', page: 1, rect: { x: 0, y: 0, w: 10, h: 10 } }
  expect(applyDowntimeMoves([pc], ['s'], { s: [shape(imported.name, 1)] }, 'short').pcs).toBeUndefined()
  const out = applyDowntimeMoves([pc], ['s'], { s: [shape(imported.name, 1)] }, 'short', {}, () => 0, {}, [imported])
  expect(out.pcs?.[0]).toMatchObject({ ancestry: imported.name, hf: { shapeshifter: { feature: 1 } } })
  expect(out.pcs?.[0].heritage?.ancestry.features.map((feature) => feature.name)).toEqual(['Primo inventato', 'Secondo inventato'])
})

it('cambiare privilegio nell’origine mista corrente conserva retaggio, comunità e altri dati HF', () => {
  const base = hero({ ancestry: 'Retaggio inventato', hpMax: 7 }), h = heritageOf(base)
  const mixed = { ...base, heritage: { ...h, ancestry: { ...h.ancestry, mode: 'mixed' as const, ancestries: ['Gigante', 'Aetheris'], firstFrom: 'Gigante', secondFrom: 'Aetheris', notes: 'Storia originale inventata' } } }
  const configured = configureShapeshifter(mixed, 0).pc!
  const out = applyDowntimeMoves([configured], ['s'], { s: [shape(currentAncestryKey(configured), 1)] }, 'short')
  expect(out.pcs?.[0].heritage).toBe(configured.heritage)
  expect(out.pcs?.[0].community).toBe(configured.community)
  expect(out.pcs?.[0]).toMatchObject({ ancestry: base.ancestry, hpMax: 6, hf: { transformation: 'shapeshifter', shapeshifter: { feature: 1 }, favor: 7, feedTokens: 4 } })
})

it('le chiamate precedenti restano compatibili, incluso remains come settimo argomento', () => {
  const pc = hero({ hf: { transformation: 'reanimated' } })
  expect(applyDowntimeMoves([pc], ['s'], { s: [{ key: 'prepare' }] }, 'short').pcs?.[0].hope).toBe(3)
  const rng = vi.fn(() => 0)
  const out = applyDowntimeMoves([pc], ['s'], { s: [{ key: 'wounds', tableValue: 1 }] }, 'short', {}, rng, { s: true })
  expect(out.pcs?.[0].hpMarked).toBe(1)
  expect(rng).not.toHaveBeenCalled()
})
