import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import type { DualityResult } from './dice.ts'
import { hfHopeFeatureOwners, hfHopeFeatureUsed, hfOutcomeTracks, resolveHfHopeFeature, type HfFailureContext } from './hfHopeFeatures.ts'

/** Strega, Warlock e alleato inventati; tracce prima/dopo come le registra il pannello dadi. */
const pc = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: id, coreRules: 'manual', hope: 5, stressMax: 6, stressMarked: 1, hpMax: 6, hpMarked: 0, ...patch })
const failed = (withHope: boolean): DualityResult => ({ hope: withHope ? 6 : 3, fear: withHope ? 3 : 6, total: 9, modifier: 0, extra: 0, advantageDice: [], advantageApplied: 0, withHope, crit: false, success: false, difficulty: 12, outcome: withHope ? 'failHope' : 'failFear' } as DualityResult)
function context(actor: PC, withHope: boolean, reaction = false): { pcs: PC; context: HfFailureContext } {
  // le reazioni non generano Speranza né Paura
  const after = withHope && !reaction ? { ...actor, hope: actor.hope + 1 } : actor
  return { pcs: after, context: { id: 'roll-1', actorId: actor.id, rollStamp: 1, roll: failed(withHope), reaction, applied: true, outcomeBefore: hfOutcomeTracks(actor), outcomeAfter: hfOutcomeTracks(after), fearGained: withHope || reaction ? 0 : 1 } }
}
const confirm = { confirmed: true, rangeConfirmed: true }

describe('Fascino della Strega', () => {
  it('un tiro azione fallito di un alleato diventa un successo con Paura: 3 Speranze della Strega, nessuna Paura in più', () => {
    const witch = pc('w', { classId: 'witch' }), ally = pc('a')
    const { pcs: allyAfter, context: ctx } = context(ally, false)
    const done = resolveHfHopeFeature([witch, allyAfter], [witch, allyAfter], ctx, { ownerId: 'w', kind: 'witch-charm', ...confirm })
    expect(done.problem).toBeUndefined()
    expect(done.roll).toMatchObject({ success: true, withHope: false, crit: false, hope: 3, fear: 6, total: 9 })
    expect(done.pcs?.[0].hope).toBe(2)
    // fallimento con Paura e successo con Paura: la Paura del GM resta quella già guadagnata
    expect(done.fearDelta).toBe(0)
    expect(hfHopeFeatureUsed(done.pcs![1], 'roll-1')).toBe(true)
    expect(resolveHfHopeFeature(done.pcs!, done.pcs!, ctx, { ownerId: 'w', kind: 'witch-charm', ...confirm }).problem).toBeTruthy()
  })
  it('revoca la Speranza del fallimento con Speranza e non vale per le reazioni', () => {
    const witch = pc('w', { classId: 'witch' }), ally = pc('a')
    const { pcs: allyAfter, context: ctx } = context(ally, true)
    const done = resolveHfHopeFeature([witch, allyAfter], [witch, allyAfter], ctx, { ownerId: 'w', kind: 'witch-charm', ...confirm })
    expect(done.pcs?.[1].hope).toBe(ally.hope)
    expect(done.fearDelta).toBe(1)
    const reaction = context(ally, false, true)
    expect(hfHopeFeatureOwners([witch, reaction.pcs], 'a', true)).toEqual([])
    expect(resolveHfHopeFeature([witch, reaction.pcs], [witch, reaction.pcs], reaction.context, { ownerId: 'w', kind: 'witch-charm', ...confirm }).problem).toBeTruthy()
  })
  it('rifiuta senza conferme, con Speranza insufficiente o con conseguenze già cambiate, senza modificare nulla', () => {
    const witch = pc('w', { classId: 'witch' }), ally = pc('a')
    const { pcs: allyAfter, context: ctx } = context(ally, false)
    expect(resolveHfHopeFeature([witch, allyAfter], [witch, allyAfter], ctx, { ownerId: 'w', kind: 'witch-charm', confirmed: true, rangeConfirmed: false }).pcs).toBeUndefined()
    expect(resolveHfHopeFeature([{ ...witch, hope: 2 }, allyAfter], [{ ...witch, hope: 2 }, allyAfter], ctx, { ownerId: 'w', kind: 'witch-charm', ...confirm }).pcs).toBeUndefined()
    const hurt = { ...allyAfter, hpMarked: 1 }
    expect(resolveHfHopeFeature([witch, hurt], [witch, hurt], ctx, { ownerId: 'w', kind: 'witch-charm', ...confirm }).problem).toContain('cambiate')
    // fuori dal gruppo in gioco nessuna rettifica
    expect(resolveHfHopeFeature([witch, allyAfter], [allyAfter], ctx, { ownerId: 'w', kind: 'witch-charm', ...confirm }).pcs).toBeUndefined()
  })
})

describe('Dono del Patrono', () => {
  it('solo il Warlock sul proprio tiro fallito, anche di reazione: rilancio con vantaggio e conseguenze nuove', () => {
    const warlock = pc('k', { classId: 'warlock' })
    const { pcs: after, context: ctx } = context(warlock, true, true)
    expect(hfHopeFeatureOwners([after, pc('a')], 'k', true).map((o) => o.kind)).toEqual(['patron-boon'])
    expect(hfHopeFeatureOwners([after, pc('a')], 'a', false)).toEqual([])
    const done = resolveHfHopeFeature([after], [after], ctx, { ownerId: 'k', kind: 'patron-boon', ...confirm, table: { hope: 10, fear: 2, advantageDie: 4 } })
    expect(done.problem).toBeUndefined()
    expect(done.roll).toMatchObject({ hope: 10, fear: 2, total: 16, success: true, withHope: true, advantageApplied: 4 })
    // reazione: 5 − 3 del Dono, nessuna Speranza dal nuovo esito
    expect(done.pcs?.[0].hope).toBe(2)
    expect(done.fearDelta).toBe(0)
    expect(resolveHfHopeFeature(done.pcs!, done.pcs!, ctx, { ownerId: 'k', kind: 'patron-boon', ...confirm }).problem).toBeTruthy()
  })
  it('sul tiro azione revoca la Speranza del fallimento e applica quella del nuovo successo', () => {
    const warlock = pc('k', { classId: 'warlock' }), { pcs: after, context: ctx } = context(warlock, true)
    const done = resolveHfHopeFeature([after], [after], ctx, { ownerId: 'k', kind: 'patron-boon', ...confirm, table: { hope: 10, fear: 2, advantageDie: 4 } })
    // 5 + 1 revocata − 3 del Dono + 1 del successo con Speranza
    expect(done.pcs?.[0].hope).toBe(3)
  })
  it('dadi del rilancio fuori intervallo respinti prima del pagamento', () => {
    const warlock = pc('k', { classId: 'warlock' }), { pcs: after, context: ctx } = context(warlock, false)
    expect(resolveHfHopeFeature([after], [after], ctx, { ownerId: 'k', kind: 'patron-boon', ...confirm, table: { hope: 13, fear: 2, advantageDie: 4 } }).pcs).toBeUndefined()
  })
})
