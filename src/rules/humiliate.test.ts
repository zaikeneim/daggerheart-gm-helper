import { expect, it } from 'vitest'
import type { Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { applyPcEvent } from './effects.ts'
import { canHumiliate, resolveHumiliate, type HumiliateContext, type HumiliateRequest } from './humiliate.ts'

const owner = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Patto inventato', classId: 'warlock', subclass: "Patto dell'Ira", subclassStage: 'specialization', level: 5, hope: 3, hf: { favor: 5 }, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Prova inventata', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template: { ...blankAdversary(), hp: 5, stress: 3 }, hpMarked: 1, stressMarked: 2, defeated: false, acted: false, tokens: 0, conditions: [], notes: 'GM_ONLY inventato' }] })
const context: HumiliateContext = { id: 'r', actorId: 'p', combatId: 'c', reaction: false, roll: { withHope: true, crit: false, success: true } }
const request: HumiliateRequest = { targetId: 'a', favor: 2, confirmed: true, successConfirmed: false }
const run = (p = owner(), ctx = context, req = request, c = fight()) => resolveHumiliate([p], [p], c, ctx, req)

it('spende Favori, impone Stress e applica un solo PF per lo Stress non marcabile', () => {
  const p = owner(), c = fight(), out = run(p, context, request, c)
  expect(out.pcs?.[0]).toMatchObject({ hope: 3, stressMarked: 0, hf: { favor: 3 } })
  expect(out.combat?.adversaries[0]).toMatchObject({ stressMarked: 3, hpMarked: 2, acted: false })
  expect(out.report).toEqual({ favor: 2, stress: 1, hp: 1, defeated: false })
  expect(p.hf?.favor).toBe(5); expect(c.adversaries[0].stressMarked).toBe(2)
})
it('fonte acquisita, non soltanto livello o stadio della classe primaria diversa', () => {
  expect(canHumiliate(owner({ subclass: 'Pact of the Wrathful' }))).toBe(true)
  expect(canHumiliate(owner({ level: 10, subclassStage: 'foundation' }))).toBe(false)
  expect(canHumiliate(owner({ classId: 'wizard', multiclass: { classId: 'warlock', subclass: "Patto dell'Ira", spellcastTrait: 'presence' }, subclassStage: 'mastery' }))).toBe(false)
  expect(canHumiliate(owner({ subclass: "Patto dell'Infinito" }))).toBe(false)
  for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: 6 }]) expect(run(owner(patch)).pcs).toBeUndefined()
})
it('niente costo su fallimento, Paura o reazione; il critico resta un successo', () => {
  for (const ctx of [{ ...context, reaction: true }, { ...context, roll: { ...context.roll, success: false } }, { ...context, roll: { ...context.roll, withHope: false } }]) expect(run(owner(), ctx).pcs).toBeUndefined()
  expect(run(owner(), { ...context, roll: { crit: true, withHope: true } }).pcs).toBeDefined()
})
it('senza Difficoltà richiede conferma del successo oltre a bersaglio e momento', () => {
  const ctx = { ...context, roll: { withHope: true, crit: false } }
  expect(run(owner(), ctx).pcs).toBeUndefined()
  expect(run(owner(), ctx, { ...request, successConfirmed: true }).pcs).toBeDefined()
  expect(run(owner(), context, { ...request, confirmed: false }).pcs).toBeUndefined()
})
it('quantità non valida o Favore insufficiente non cambiano nessuno stato', () => {
  for (const favor of [0, -1, 1.5, NaN, Infinity, 6]) expect(run(owner(), context, { ...request, favor }).pcs).toBeUndefined()
  expect(run(owner({ hf: { favor: NaN } })).pcs).toBeUndefined()
})
it('gruppo, scontro e bersaglio devono esistere ancora', () => {
  const p = owner(), c = fight()
  expect(resolveHumiliate([p], [], c, context, request).pcs).toBeUndefined()
  expect(run(p, { ...context, combatId: 'altro' }).pcs).toBeUndefined()
  expect(run(p, context, { ...request, targetId: 'mancante' }).pcs).toBeUndefined()
  c.adversaries[0].defeated = true
  expect(run(p, context, request, c).pcs).toBeUndefined()
  c.adversaries[0].defeated = false; c.adversaries[0].stressMarked = 4
  expect(run(p, context, request, c).pcs).toBeUndefined()
})
it('una sola risoluzione per evento; niente riserva storica o cancellazione di altri effetti', () => {
  const p = owner({ effects: [{ id: 'indipendente', name: 'Prova originale', source: 'GM', conditions: ['vulnerable'], expires: 'manual' }] })
  const first = run(p)
  expect(resolveHumiliate(first.pcs!, first.pcs!, first.combat!, context, request).pcs).toBeUndefined()
  expect(first.pcs![0].effects).toContainEqual(p.effects![0])
  const second = run(first.pcs![0], { ...context, id: 'r2' })
  expect(second.pcs?.[0].effects?.filter((e) => e.id.startsWith('hf:humiliate:'))).toHaveLength(1)
  expect(applyPcEvent(second.pcs![0], 'action').effects).toEqual(p.effects)
})
it('assenti e alleati restano intatti; il solo bersaglio può essere sconfitto', () => {
  const p = owner(), absent = { ...newPc(), id: 'out', name: 'Assente inventato' }, c = fight()
  c.adversaries[0].hpMarked = 4
  const out = resolveHumiliate([p, absent], [p], c, context, request)
  expect(out.pcs?.[1]).toBe(absent)
  expect(out.report?.defeated).toBe(true)
  expect(out.combat?.adversaries[0].hpMarked).toBe(5)
})
it('PF malformati o una sconfitta non coerente non consumano Favore', () => {
  for (const hp of [NaN, -1, 1.5, 5]) {
    const c = fight(); c.adversaries[0].hpMarked = hp
    expect(run(owner(), context, request, c).pcs).toBeUndefined()
  }
})
