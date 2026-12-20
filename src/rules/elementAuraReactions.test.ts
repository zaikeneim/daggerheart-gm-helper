import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { Combat, PC } from '../types.ts'
import { rollDamage, rollDuality } from './dice.ts'
import { availableAttackMoments, resolveAttackMoment, type AttackMomentContext, type AttackMomentRequest } from './attackMoments.ts'
const ally = (): PC => ({ ...newPc(), id: 'fighter', classId: 'warrior', subclass: 'Chiamata del Coraggio', name: 'Alleato inventato' })
const druid = (id = 'druid'): PC => ({ ...newPc(), id, name: `Druido inventato ${id}`, classId: 'druid', subclass: 'Custode degli Elementi', subclassStage: 'specialization', classState: { channel: { element: 'fire', aura: true } } })
const fight = (): Combat => ({ id: 'c', name: 'Prova originale', startedAt: 0, gmActivations: 0, environment: null, adversaries: [{ id: 'a', label: 'Avversario inventato', template: { ...blankAdversary(), hp: 6, stress: 5 }, hpMarked: 2, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' }] })
const context = (): AttackMomentContext => ({ id: 'hit', ownerId: 'fighter', combatId: 'c', targetId: 'a', roll: rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, difficulty: 5, table: { hope: 10, fear: 2 } }), damage: rollDamage('d6', false, () => 0)!, magic: false, weaponDice: 1, used: [] })
// Campo facoltativo della richiesta, mantenuto strutturale per provare la regressione prima dell'estensione.
const request = (ids = ['druid']): AttackMomentRequest & { fireAuraOwners: string[] } => ({ kind: 'fire-aura', confirmed: true, hitConfirmed: true, dealtHp: true, fireAuraOwners: ids })
describe('Aura di Fuoco dopo il danno di un altro PG', () => {
  it('la conseguenza è disponibile anche se chi ha attaccato non è il Druido', () => {
    expect(availableAttackMoments(ally(), context(), [ally(), druid()]).some((c) => c.id === 'fire-aura')).toBe(true)
  })
  it('una fonte confermata marca solo Stress, non ripete PF, risorse o tiro', () => {
    const pcs = [ally(), druid()], c = fight(), rng = vi.fn()
    const result = resolveAttackMoment(pcs, c, context(), request(), rng)
    expect(result.problem).toBeUndefined()
    expect(result.combat?.adversaries[0]).toMatchObject({ hpMarked: 2, stressMarked: 1 })
    expect(result.pcs).toEqual(pcs)
    expect(rng).not.toHaveBeenCalled()
    expect(resolveAttackMoment(result.pcs!, result.combat!, context(), request(), rng).pcs).toBeUndefined()
  })
  it('fonti distinte si selezionano insieme, una sola volta ciascuna', () => {
    const pcs = [ally(), druid(), druid('other')]
    const result = resolveAttackMoment(pcs, fight(), context(), request(['druid', 'other']))
    expect(result.combat?.adversaries[0].stressMarked).toBe(2)
    expect(resolveAttackMoment(pcs, fight(), context(), request(['druid', 'druid'])).pcs).toBeUndefined()
  })
  it('aura terminata, fonte incapace o non acquisita non viene usata', () => {
    for (const d of [{ ...druid(), classState: { channel: null } }, { ...druid(), dead: true }, { ...druid(), unconscious: true }, { ...druid(), subclassStage: 'foundation' as const }, { ...druid(), hpMarked: 6, hpMax: 6 }]) {
      expect(resolveAttackMoment([ally(), d], fight(), context(), request()).pcs).toBeUndefined()
    }
  })
  it('senza conferma dei PF effettivi o della fonte non applica conseguenze parziali', () => {
    const pcs = [ally(), druid()], c = fight()
    for (const r of [{ ...request(), dealtHp: false }, request([]), request(['missing']), { ...request(), confirmed: false }]) expect(resolveAttackMoment(pcs, c, context(), r).pcs).toBeUndefined()
    expect(c.adversaries[0]).toMatchObject({ hpMarked: 2, stressMarked: 0 })
  })
})
