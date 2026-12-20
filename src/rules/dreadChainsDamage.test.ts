import { expect, it } from 'vitest'
import type { AdversaryMark, Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { addMark, removeMark } from './hopeFear.ts'
import { planIncomingDamage, resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Eroe inventato', classId: 'warrior', subclass: '', coreRules: 'manual', hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, armor: { id: 'armor', name: 'Armatura inventata', source: 'custom', tier: 1, baseMajor: 4, baseSevere: 9, baseScore: 3, feature: '' }, ...patch })
const fight = (marks: AdversaryMark[] = [{ kind: 'chained', pcId: 'caster', source: 'dread-chains' }]): Combat => ({ id: 'c', name: 'Scontro inventato', environment: null, startedAt: 0, adversaries: [{ id: 'a', label: 'Avversario inventato', template: { ...blankAdversary(), id: 't', hp: 5, stress: 3 }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '', marks }] })
const request = (patch: Partial<IncomingDamageRequest> = {}): IncomingDamageRequest => ({ id: 'damage', pcId: 'p', amount: 10, damageType: 'phy', resistance: 'none', useArmor: false, direct: false, attackHit: true, enemyId: 'a', ...patch })

it('la fonte Incatenata riduce i PF del danno guidato senza cambiare danni o gravità', () => {
  const pc = hero(), combat = fight(), before = structuredClone([pc, combat])
  const plan = planIncomingDamage([pc], combat, request()).plan!
  expect(plan.result).toMatchObject({ hp: 3, severity: 'severe', effectiveDamage: 10 })
  expect(plan.hp).toBe(2)
  expect(plan.notes).toContain('Incatenato: 1 PF in meno')
  expect([pc, combat]).toEqual(before)
  expect(resolveIncomingDamage([pc], combat, request(), () => 'id').pcs?.[0].hpMarked).toBe(2)
})

it('cause diverse della stessa condizione applicano una sola riduzione, anche con doppioni importati', () => {
  const combat = fight([{ kind: 'chained', pcId: 'first', source: 'dread-chains' }, { kind: 'chained', pcId: 'second', source: 'dread-chains' }, { kind: 'chained', pcId: 'first' }, { kind: 'chained', pcId: 'first', source: 'dread-chains' }])
  expect(planIncomingDamage([hero()], combat, request()).plan?.hp).toBe(2)
})

it('senza un attacco o senza la fonte effettiva non deduce Incatenato da altri avversari', () => {
  for (const req of [request({ attackHit: false }), request({ attackHit: undefined }), request({ enemyId: undefined }), request({ enemyId: 'other' })]) {
    expect(planIncomingDamage([hero()], fight(), req).plan?.hp).toBe(3)
  }
})

it('legge le cause correnti e conserva le riduzioni generiche indipendenti', () => {
  expect(planIncomingDamage([hero()], fight([]), request()).plan?.hp).toBe(3)
  expect(planIncomingDamage([hero()], fight(), request({ hpReduction: 1 })).plan?.hp).toBe(1)
  expect(planIncomingDamage([hero()], fight(), request({ amount: 1 })).plan?.hp).toBe(0)
  expect(planIncomingDamage([hero()], fight(), request({ resistance: 'immune' })).plan?.hp).toBe(0)
})

it('la riduzione segue il destinatario protetto senza consumare un’altra Armatura', () => {
  const pc = hero({ hpMarked: 4 }), guardian = hero({ id: 'g', name: 'Guardiano inventato', classId: 'guardian', subclass: 'Valoroso', subclassStage: 'mastery' })
  const out = resolveIncomingDamage([pc, guardian], fight(), request({ protection: { redirectId: 'g', confirmed: true } }), () => 'id')
  expect(out.problem).toBeUndefined()
  expect(out.pcs?.[0].hpMarked).toBe(4)
  expect(out.pcs?.[1]).toMatchObject({ hpMarked: 2, stressMarked: 1, armorMarked: 0 })
})

it('aggiungere una correzione manuale non cancella le Catene guidate dello stesso PG', () => {
  const combat = fight([{ kind: 'chained', pcId: 'p', source: 'dread-chains' }])
  const marked = addMark(combat.adversaries, 'a', { kind: 'chained', pcId: 'p' })
  expect(marked[0].marks).toEqual([{ kind: 'chained', pcId: 'p', source: 'dread-chains' }, { kind: 'chained', pcId: 'p' }])
  expect(addMark(marked, 'a', { kind: 'chained', pcId: 'p' })[0].marks).toHaveLength(2)
})

it('rimuovere una causa per fonte conserva quella manuale e le Catene altrui', () => {
  const combat = fight([{ kind: 'chained', pcId: 'p' }, { kind: 'chained', pcId: 'p', source: 'dread-chains' }, { kind: 'chained', pcId: 'q', source: 'dread-chains' }])
  expect(removeMark(combat.adversaries[0], 'chained', 'p', 'dread-chains')).toEqual([{ kind: 'chained', pcId: 'p' }, { kind: 'chained', pcId: 'q', source: 'dread-chains' }])
  expect(removeMark(combat.adversaries[0], 'chained', 'p')).toEqual([{ kind: 'chained', pcId: 'p', source: 'dread-chains' }, { kind: 'chained', pcId: 'q', source: 'dread-chains' }])
})
