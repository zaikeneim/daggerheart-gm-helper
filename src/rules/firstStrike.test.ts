import { expect, it } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { availableAttackMoments, resolveAttackMoment, type AttackMomentContext, type AttackMomentRequest } from './attackMoments.ts'
import { applyPcEvent } from './effects.ts'
import { rollDamage, rollDuality } from './dice.ts'
import { confirmFirstStrike, trackFirstStrike } from './firstStrike.ts'

const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', classId: 'assassin', subclass: 'Gilda dei Carnefici', subclassStage: 'foundation', hope: 5, ...patch })
const context = (patch: Partial<AttackMomentContext> = {}): AttackMomentContext => ({ id: 'hit', ownerId: 'p', roll: rollDuality({ modifier: 3, advantage: 0, disadvantage: 0, difficulty: 5, table: { hope: 10, fear: 2 } }), damage: rollDamage('2d6+3', false, () => 0)!, magic: false, weaponDice: 2, used: [], ...patch })
const request = (): AttackMomentRequest => ({ kind: 'assassin-first-strike', confirmed: true, hitConfirmed: true, firstHitConfirmed: true })

it('offre Primo Colpo dalla Base per il primo colpo registrato', () => {
  expect(availableAttackMoments(trackFirstStrike(pc(), 'hit', true), context()).map((c) => c.id)).toContain('assassin-first-strike')
})

it('raddoppia totale, bonus e massimo critico senza alterare dadi, risorse o gli altri PG', () => {
  const owner = trackFirstStrike(pc(), 'hit', true), other = { ...newPc(), id: 'other' }
  const ctx = context({ damage: rollDamage('2d6+3', true, () => 0)! })
  const out = resolveAttackMoment([owner, other], null, ctx, request())
  expect(out.context?.damage).toEqual({ ...ctx.damage, total: ctx.damage.total * 2 })
  expect(out.pcs?.[0]).toMatchObject({ hope: owner.hope, stressMarked: owner.stressMarked, hpMarked: owner.hpMarked })
  expect(out.pcs?.[1]).toBe(other); expect(out.combat).toBeUndefined()
})

it('non ripete lo stesso raddoppio neppure ricostruendo il contesto originale', () => {
  const owner = trackFirstStrike(pc(), 'hit', true), ctx = context()
  const out = resolveAttackMoment([owner], null, ctx, request())
  expect(out.pcs).toBeDefined()
  expect(resolveAttackMoment(out.pcs!, null, ctx, request()).pcs).toBeUndefined()
})

it('un secondo bersaglio o attacco non ricarica il primo colpo della scena', () => {
  const first = trackFirstStrike(pc(), 'hit', true), next = trackFirstStrike(first, 'second', true)
  expect(next).toBe(first)
  expect(resolveAttackMoment([next], null, context({ id: 'second', targetId: 'other' }), request()).pcs).toBeUndefined()
})

it('fallimenti e tiri senza Difficoltà restano candidati, senza perdere la precedenza', () => {
  const missed = trackFirstStrike(pc(), 'miss', false), pending = trackFirstStrike(missed, 'hit', false)
  expect(resolveAttackMoment([pending], null, context(), request()).pcs).toBeUndefined()
  expect(confirmFirstStrike(pending, 'miss')).toBe(pending)
  expect(resolveAttackMoment([confirmFirstStrike(pending, 'hit')], null, context(), request()).context).toBeDefined()
})

it('fine scena ricarica soltanto nuovi attacchi; vecchie conferme e contesti non rivivono', () => {
  for (const hit of [true, false]) {
    const owner = applyPcEvent(trackFirstStrike(pc(), 'hit', hit), 'scene')
    expect(confirmFirstStrike(owner, 'hit')).toBe(owner)
    expect(resolveAttackMoment([owner], null, context(), request()).pcs).toBeUndefined()
    expect(resolveAttackMoment([trackFirstStrike(owner, 'next', true)], null, context({ id: 'next' }), request()).context).toBeDefined()
  }
})

it('riposi e sessioni non inventano una nuova scena', () => {
  const owner = trackFirstStrike(pc(), 'hit', true)
  for (const event of ['shortRest', 'longRest', 'session', 'attack'] as const) expect(trackFirstStrike(applyPcEvent(owner, event), 'next', true).effects).toEqual(owner.effects)
})

it('ammette la Base multiclasse ma non altra gilda, PG incapace o capacità acquisita dopo il tiro', () => {
  const secondary = pc({ classId: 'wizard', subclass: 'Scuola della Conoscenza', multiclass: { classId: 'assassin', subclass: 'Gilda dei Carnefici', spellcastTrait: '' } })
  expect(resolveAttackMoment([trackFirstStrike(secondary, 'hit', true)], null, context(), request()).context).toBeDefined()
  for (const patch of [{ subclass: 'Gilda degli Avvelenatori' }, { dead: true }, { unconscious: true }, { hpMarked: 6, hpMax: 6 }]) {
    expect(resolveAttackMoment([{ ...trackFirstStrike(pc(), 'hit', true), ...patch }], null, context(), request()).pcs).toBeUndefined()
  }
  expect(resolveAttackMoment([pc()], null, context(), request()).pcs).toBeUndefined()
})

it('rifiuta conferma mancante, colpo fallito, danno già applicato e valori invalidi senza RNG', () => {
  const owner = trackFirstStrike(pc(), 'hit', true), rng = () => { throw new Error('RNG vietato') }
  expect(resolveAttackMoment([owner], null, context(), { ...request(), confirmed: false }, rng).pcs).toBeUndefined()
  expect(resolveAttackMoment([owner], null, context(), { ...request(), firstHitConfirmed: false }, rng).pcs).toBeUndefined()
  for (const ctx of [context({ roll: { ...context().roll, success: false } }), context({ committed: true }), context({ damage: { ...context().damage, total: Number.NaN } })]) {
    expect(resolveAttackMoment([owner], null, ctx, request(), rng).pcs).toBeUndefined()
  }
})

it('modificatori successivi mantengono il raddoppio senza raddoppiare la somma fissa della Combo', () => {
  const owner = trackFirstStrike(pc({ multiclass: { classId: 'brawler', subclass: 'Artista Marziale', spellcastTrait: '' } }), 'hit', true)
  const ctx = context({ meleeWeapon: true })
  const first = resolveAttackMoment([owner], null, ctx, request())
  const combo = resolveAttackMoment(first.pcs!, null, first.context!, { kind: 'brawler-combo', confirmed: true, hitConfirmed: true, comboRolls: [2, 1] })
  expect(combo.context?.damage.total).toBe(ctx.damage.total * 2 + 3)
  const reversed = resolveAttackMoment([owner], null, ctx, { kind: 'brawler-combo', confirmed: true, hitConfirmed: true, comboRolls: [2, 1] })
  expect(resolveAttackMoment(reversed.pcs!, null, reversed.context!, request()).context?.damage.total).toBe(combo.context?.damage.total)
})

it('non produce danni negativi quando i modificatori assorbono anche la Combo', () => {
  const owner = trackFirstStrike(pc({ multiclass: { classId: 'brawler', subclass: 'Artista Marziale', spellcastTrait: '' } }), 'hit', true)
  const ctx = context({ meleeWeapon: true, damage: rollDamage('d6-10', false, () => 0)! })
  const first = resolveAttackMoment([owner], null, ctx, request())
  const comboRequest: AttackMomentRequest = { kind: 'brawler-combo', confirmed: true, hitConfirmed: true, comboRolls: [2, 1] }
  const combo = resolveAttackMoment(first.pcs!, null, first.context!, comboRequest)
  expect(combo.context?.damage.total).toBe(0)
  const reversed = resolveAttackMoment([owner], null, ctx, comboRequest)
  expect(resolveAttackMoment(reversed.pcs!, null, reversed.context!, request()).context?.damage.total).toBe(0)
})

it('rifiuta danni frazionari, infiniti o troppo grandi senza consumare il marker', () => {
  const owner = trackFirstStrike(pc(), 'hit', true)
  for (const total of [0.5, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER, -1]) {
    expect(resolveAttackMoment([owner], null, context({ damage: { ...context().damage, total } }), request()).pcs).toBeUndefined()
  }
})

it('raddoppio del singolo dado e Primo Colpo danno lo stesso totale nei due ordini', () => {
  const owner = trackFirstStrike(pc({ multiclass: { classId: 'sorcerer', subclass: 'Potere Primordiale', spellcastTrait: 'instinct' } }), 'hit', true)
  const ctx = context({ magic: true })
  const manipulate: AttackMomentRequest = { kind: 'primal-double', indices: [0], confirmed: true, hitConfirmed: true }
  const first = resolveAttackMoment([owner], null, ctx, request())
  const after = resolveAttackMoment(first.pcs!, null, first.context!, manipulate)
  expect(after.context?.damage.total).toBe((ctx.damage.total + ctx.damage.rolls[0]) * 2)
  const reversed = resolveAttackMoment([owner], null, ctx, manipulate)
  expect(resolveAttackMoment(reversed.pcs!, null, reversed.context!, request()).context?.damage).toEqual(after.context?.damage)
})
