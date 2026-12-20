import { describe, expect, it } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { ENCHANTED_HELP, prepareCooperation, settleCooperation, swapCooperativeDice, tagCost, type CooperationRequest } from './cooperation.ts'
import { addSlayerDie, slayerCapacity } from './coreTactics.ts'
import { pcStats } from './equipment.ts'
import { classAction } from './classActions.ts'
import { applyPcEvent } from './effects.ts'
import { finishTacticRoll, NO_TACTICS } from './tacticRoll.ts'
import { rollDuality } from './dice.ts'

const slayer = (): PC => ({ ...newPc(), id: 's', classId: 'warrior', subclass: 'Chiamata dello Sterminatore', proficiency: 2, classState: { slayerDice: 2 }, effects: [{ id: 'transcend', name: 'Competenza temporanea inventata', source: 'Test', expires: 'shortRest', conditions: [], modifiers: { proficiency: 1 } }] })

describe('cooperazione e capacità di sottoclasse', () => {
  it('Commilitoni riduce il costo anche se entrambi sono maestri del Coraggio', () => {
    const a: PC = { ...newPc(), classId: 'warrior', subclass: 'Chiamata del Coraggio', subclassStage: 'mastery' }
    expect(tagCost(a, { ...a, id: 'altro' })).toBe(2)
  })
  it('Competenza generale temporanea modifica il limite senza riscrivere il valore base', () => {
    const p = slayer(), added = addSlayerDie(p)
    expect(added.proficiency).toBe(2); expect(added.classState?.slayerDice).toBe(3)
    expect(classAction([p], p.id, { kind: 'slayerGain', rollId: 'new' }, () => 'id').pcs?.[0].classState?.slayerDice).toBe(3)
    const r = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, table: { hope: 10, fear: 2 } })
    expect(finishTacticRoll(p, { ...NO_TACTICS, storeSlayer: true }, null, r, 'new', false)).toMatchObject({ replaceHope: true, pc: { classState: { slayerDice: 3 } } })
  })
  it('la fine del bonus blocca nuovi dadi ma non cancella silenziosamente quelli conservati', () => {
    const p = applyPcEvent({ ...slayer(), classState: { slayerDice: 3 } }, 'shortRest')
    expect(addSlayerDie(p).classState?.slayerDice).toBe(3)
    expect(classAction([p], p.id, { kind: 'slayerGain', rollId: 'new' }, () => 'id').pcs).toBeUndefined()
  })
  it('Dominio di Fuoco aumenta la Competenza dei danni, non il limite della riserva', () => {
    const p: PC = { ...newPc(), classId: 'druid', subclass: 'Custode degli Elementi', subclassStage: 'mastery', proficiency: 2, classState: { channel: { element: 'fire', aura: false, allies: [] } } }
    expect(pcStats(p).proficiency).toBe(3); expect(slayerCapacity(p)).toBe(2)
  })
})

describe('Aiuto Incantato dopo il tiro', () => {
  const pcs = (): PC[] => [{ ...newPc(), id: 'a', name: 'Incantatore inventato', hope: 4, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 } }, { ...newPc(), id: 'b', name: 'Aiutante inventato', classId: 'sorcerer', subclass: 'Potere Primordiale', subclassStage: 'specialization', hope: 3 }]
  const request: CooperationRequest = { mode: 'help', confirmed: true, difficulty: 15, actors: [{ id: 'a', trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, spell: true, table: { hope: 3, fear: 9 } }, { id: 'b', trait: 'instinct', modifier: 0, advantage: 0, disadvantage: 0, helpValue: 6 }] }
  it('scambia i risultati dopo averli visti, paga aiutante e uso lungo e applica un solo esito', () => {
    const party = pcs(), draft = prepareCooperation(party, request).draft!
    expect(draft.rolls[0]).toMatchObject({ total: 18, withHope: false })
    const r = settleCooperation(draft, party, 0, Math.random, { swapHelperId: 'b' })
    expect(r.roll).toMatchObject({ total: 18, hope: 9, fear: 3, outcome: 'successHope' })
    expect(r.fear).toBe(0); expect(r.pcs!.map((p) => p.hope)).toEqual([5, 2])
    expect(r.pcs![1].resources).toContainEqual(expect.objectContaining({ id: ENCHANTED_HELP, current: 0, refresh: 'longRest' }))
    expect(party[1].resources).toBeUndefined()
  })
  it('breve e sessione non ricaricano lo scambio; il riposo lungo sì', () => {
    const party = pcs(), draft = prepareCooperation(party, request).draft!, used = settleCooperation(draft, party, 0, Math.random, { swapHelperId: 'b' }).pcs!
    for (const event of ['shortRest', 'session'] as const) {
      const next = used.map((p) => applyPcEvent(p, event)), another = prepareCooperation(next, request).draft!
      expect(settleCooperation(another, next, 0, Math.random, { swapHelperId: 'b' }).problem).toMatch(/Aiuto Incantato/)
    }
    const next = used.map((p) => applyPcEvent(p, 'longRest')), another = prepareCooperation(next, request).draft!
    expect(settleCooperation(another, next, 0, Math.random, { swapHelperId: 'b' }).pcs).toBeDefined()
  })
  it('non concede lo scambio a base, non-aiutanti o a un tiro non Incantesimo', () => {
    for (const party of [[pcs()[0], { ...pcs()[1], subclassStage: 'foundation' as const }], pcs()]) {
      const req = party[1].subclassStage === 'foundation' ? request : { ...request, actors: request.actors.map((a) => ({ ...a, spell: false })) }
      const draft = prepareCooperation(party, req).draft!
      expect(settleCooperation(draft, party, 0, Math.random, { swapHelperId: 'b' }).pcs).toBeUndefined()
    }
    const party = pcs(), draft = prepareCooperation(party, request).draft!
    expect(settleCooperation(draft, party, 0, Math.random, { swapHelperId: 'a' }).pcs).toBeUndefined()
  })
  it('non rilancia nulla e conserva i metadati delle facce eccezionali', () => {
    const r = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, hopeDie: 20, table: { hope: 19, fear: 2 }, difficulty: 15 })
    expect(swapCooperativeDice(r)).toMatchObject({ hope: 2, fear: 19, total: 21, hopeSides: 20, withHope: false, success: true })
  })
})
