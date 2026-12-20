import { expect, it } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { applyPcEvent } from './effects.ts'
import { rollDuality, type DualityResult } from './dice.ts'
import { trackFirstStrike } from './firstStrike.ts'
import { canTrueStrike, resolveTrueStrike, trueStrikeSpent, type TrueStrikeContext } from './trueStrike.ts'

const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'assassin', classId: 'assassin', subclass: 'Gilda dei Carnefici', subclassStage: 'mastery', level: 8, hope: 4, ...patch })
const roll = (patch: Partial<DualityResult> = {}): DualityResult => ({ ...rollDuality({ modifier: 1, advantage: 1, disadvantage: 0, difficulty: 20, table: { hope: 2, fear: 8, advantageDie: 4, extra: 3 } }), ...patch })
const context = (patch: Partial<TrueStrikeContext> = {}): TrueStrikeContext => ({ id: 'attack-original', ownerId: 'assassin', acquiredAtRoll: true, roll: roll(), ...patch })
const request = { confirmed: true }

it('paga una Speranza, conserva dadi e Paura e rettifica soltanto successo ed esito', () => {
  const owner = pc({ classState: { vanished: true, cloaked: true }, hf: { transformation: 'werewolf', wolfForm: true } }), ctx = context(), before = structuredClone({ owner, ctx })
  const result = resolveTrueStrike(owner, ctx, request)
  expect(result.pc?.hope).toBe(3)
  expect(result.roll).toEqual({ ...ctx.roll, success: true, outcome: 'successFear' })
  expect(result.pc).toMatchObject({ stressMarked: owner.stressMarked, hpMarked: owner.hpMarked, classState: owner.classState, hf: owner.hf })
  expect(result.pc?.effects).toContainEqual({ id: 'hf:true-strike:spent', name: 'Colpo Preciso · uso consumato', source: 'Gilda dei Carnefici', expires: 'longRest', conditions: [] })
  expect({ owner, ctx }).toEqual(before)
})

it('non concede un secondo uso ricostruendo il vecchio attacco o cambiando identità', () => {
  const paid = resolveTrueStrike(pc(), context(), request).pc!
  expect(trueStrikeSpent(paid)).toBe(true)
  for (const id of ['attack-original', 'another-attack']) expect(resolveTrueStrike(paid, context({ id }), request).pc).toBeUndefined()
})

it('conserva un fallimento con Speranza senza ripetere premi o costo del Lupo', () => {
  const owner = pc({ hf: { transformation: 'werewolf', wolfForm: true }, stressMarked: 3 }), ctx = context({ roll: roll({ hope: 8, fear: 2, withHope: true, outcome: 'failHope' }) })
  const result = resolveTrueStrike(owner, ctx, request)
  expect(result.roll).toEqual({ ...ctx.roll, success: true, outcome: 'successHope' })
  expect(result.pc).toMatchObject({ hope: 3, stressMarked: 3, hf: { wolfForm: true } })
})

it('richiede la Maestria acquisita della primaria, non livello alto, Base o multiclasse', () => {
  expect(canTrueStrike(pc({ subclass: 'Executioners Guild' }))).toBe(true)
  for (const owner of [
    pc({ subclassStage: 'foundation', level: 10 }), pc({ subclassStage: 'specialization' }), pc({ subclass: 'Gilda degli Avvelenatori' }),
    pc({ classId: 'wizard', subclass: 'Scuola della Conoscenza', multiclass: { classId: 'assassin', subclass: 'Gilda dei Carnefici', spellcastTrait: 'agility' } }),
  ]) {
    expect(canTrueStrike(owner)).toBe(false)
    expect(resolveTrueStrike(owner, context(), request).pc).toBeUndefined()
  }
})

it('rifiuta acquisizione successiva, altro proprietario, attacco senza identità e PG incapace', () => {
  for (const ctx of [context({ acquiredAtRoll: false }), context({ ownerId: 'someone-else' }), context({ id: '' })]) expect(resolveTrueStrike(pc(), ctx, request).pc).toBeUndefined()
  for (const owner of [pc({ dead: true }), pc({ unconscious: true }), pc({ hpMarked: 5, hpMax: 5 }), pc({ hpMarked: NaN }), pc({ hpMax: 0 })]) {
    const before = structuredClone(owner)
    expect(resolveTrueStrike(owner, context(), request).pc).toBeUndefined()
    expect(owner).toEqual(before)
  }
})

it('un esito ignoto richiede la conferma del fallimento; un successo o un critico non si rettifica', () => {
  const unknown = context({ roll: roll({ difficulty: undefined, success: undefined, outcome: undefined }) })
  expect(resolveTrueStrike(pc(), unknown, request).pc).toBeUndefined()
  expect(resolveTrueStrike(pc(), unknown, { ...request, failedConfirmed: true }).roll).toEqual({ ...unknown.roll, success: true, outcome: 'successFear' })
  for (const final of [roll({ success: true, outcome: 'successFear' }), roll({ hope: 8, fear: 8, crit: true, success: false })]) expect(resolveTrueStrike(pc(), context({ roll: final }), { ...request, failedConfirmed: true }).pc).toBeUndefined()
  expect(resolveTrueStrike(pc(), context(), { confirmed: false }).pc).toBeUndefined()
})

it('ricarica soltanto al riposo lungo e mantiene le fonti indipendenti', () => {
  const source = { id: 'other', name: 'Fonte inventata', source: 'Test originale', expires: 'manual' as const, conditions: ['vulnerable' as const] }
  const paid = resolveTrueStrike(pc({ effects: [source] }), context(), request).pc!
  for (const event of ['scene', 'session', 'shortRest', 'attack', 'action', 'hit', 'rollFear'] as const) {
    const refreshed = applyPcEvent(paid, event)
    expect(trueStrikeSpent(refreshed)).toBe(true)
    expect(resolveTrueStrike(refreshed, context({ id: 'new-attack' }), request).pc).toBeUndefined()
  }
  const refreshed = applyPcEvent(paid, 'longRest')
  expect(trueStrikeSpent(refreshed)).toBe(false); expect(refreshed.effects).toContainEqual(source)
  expect(resolveTrueStrike(refreshed, context({ id: 'new-attack' }), request).pc).toBeDefined()
})

it('revoca Coraggio insieme al costo: nessun pagamento parziale o utilizzo di una Speranza non propria', () => {
  const ctx = context({ courageGain: 1 })
  expect(resolveTrueStrike(pc({ hope: 2 }), ctx, request).pc?.hope).toBe(0)
  for (const hope of [0, 1, NaN, Infinity, -1, 1.5]) {
    const owner = pc({ hope }), before = structuredClone(owner)
    expect(resolveTrueStrike(owner, ctx, request).pc).toBeUndefined()
    expect(owner).toEqual(before); expect(trueStrikeSpent(owner)).toBe(false)
  }
  expect(resolveTrueStrike(pc({ hope: 1 }), context(), request).pc?.hope).toBe(0)
  for (const courageGain of [-1, 2, NaN, 0.5]) expect(resolveTrueStrike(pc(), context({ courageGain }), request).pc).toBeUndefined()
})

it('conferma Primo Colpo soltanto sullo stesso attacco dopo il pagamento riuscito', () => {
  const owner = trackFirstStrike(pc(), 'attack-original', false)
  const paid = resolveTrueStrike(owner, context(), request).pc!
  expect(paid.effects).toContainEqual(expect.objectContaining({ id: 'hf:first-strike:ready:attack-original' }))
  const other = resolveTrueStrike(owner, context({ id: 'another-attack' }), request).pc!
  expect(other.effects).toContainEqual(expect.objectContaining({ id: 'hf:first-strike:pending:attack-original' }))
  const insufficient = { ...owner, hope: 0 }, before = structuredClone(insufficient)
  expect(resolveTrueStrike(insufficient, context(), request).pc).toBeUndefined()
  expect(insufficient).toEqual(before)
})

it('rifiuta dati di tiro non numerici o fuori facce senza consumare privilegi', () => {
  const owner = pc(), before = structuredClone(owner)
  for (const patch of [
    { total: NaN }, { modifier: Infinity }, { extra: 0.5 }, { hope: 13 }, { fear: 0 }, { hopeSides: 10 as 12 },
    { fearSides: NaN }, { advantageApplied: Infinity }, { advantageDice: [NaN] }, { difficulty: 0 },
  ]) expect(resolveTrueStrike(owner, context({ roll: roll(patch) }), request).pc).toBeUndefined()
  expect(owner).toEqual(before); expect(trueStrikeSpent(owner)).toBe(false)
})
