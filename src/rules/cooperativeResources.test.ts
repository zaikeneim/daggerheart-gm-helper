import { expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import type { Combat, PC } from '../types.ts'
import { blankAdversary } from '../store/factories.ts'
import { NO_TACTICS } from './tacticRoll.ts'
import { prepareCooperation, settleCooperation, type CooperationRequest } from './cooperation.ts'

const p = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: id, coreRules: 'manual', traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, hope: 6, ...patch })
const request = (mode: 'help' | 'group' | 'tag' = 'tag'): CooperationRequest => ({ id: 'co', mode, difficulty: 14, confirmed: true, actors: ['a', 'b'].map((id) => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, classAdvantage: false, table: { hope: 8, fear: 4 }, helpValue: 1 })) })
it('Iniziato e Padronanza Affinata usano le Esperienze e i costi del solo partecipante', () => {
  const pcs = [p('a', { classId: 'wizard', subclass: 'Scuola della Conoscenza', subclassStage: 'mastery', experiences: [{ name: 'Studio', bonus: 2 }] }), p('b')], req = request()
  req.actors[0].experiences = [0]; req.actors[0].experienceModes = { stressKeys: ['pc:0'], mastery: {} }
  const draft = prepareCooperation(pcs, req).draft!
  expect(draft.rolls[0].total).toBe(16); expect(draft.pcs[0].stressMarked).toBe(1); expect(draft.pcs[0].hope).toBe(3)
  req.actors[0].experienceModes = { stressKeys: [], mastery: { 'pc:0': 5 } }
  expect(prepareCooperation(pcs, req).draft?.pcs[0].hope).toBe(3)
})
it('Tattiche Aiuto aggiunge Esperienza dell’aiutante pagando dalla riserva del beneficiario', () => {
  const tactician = { id: 't', inLoadout: true, exhausted: false, tokens: 0, card: { id: 'r', name: 'Tattiche', domain: 'Bone', level: 3, type: 'Ability' as const, recallCost: 1, text: '', source: 'custom' as const } }
  const pcs = [p('a'), p('b', { experiences: [{ name: 'Tattica', bonus: 3 }], domainCards: [tactician] })], req = request('help')
  req.actors[1].tacticianExperience = 0
  const draft = prepareCooperation(pcs, req).draft!
  expect(draft.rolls[0].total).toBe(16); expect(draft.pcs.map((pc) => pc.hope)).toEqual([5, 5])
  const rng = vi.fn(() => 0)
  expect(prepareCooperation([{ ...pcs[0], hope: 0 }, pcs[1]], req, rng).draft).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
})
it('Preghiera modifica il tiro scelto e paga il Consacrato esterno ai partecipanti una volta', () => {
  const pcs = [p('a'), p('b'), p('s', { classId: 'seraph', classState: { prayerDice: [{ id: 'die', value: 3 }] } })], draft = prepareCooperation(pcs, request()).draft!
  const done = settleCooperation(draft, pcs, 0, () => 0, { prayers: [{ ownerId: 's', targetId: 'a', dieIds: ['die'], confirmed: true }] })
  expect(done.roll).toMatchObject({ total: 15, success: true })
  expect(done.pcs?.[2].classState?.prayerDice).toEqual([])
  expect(settleCooperation(draft, done.pcs!, 0, () => 0, { prayers: [{ ownerId: 's', targetId: 'a', dieIds: ['die'], confirmed: true }] }).pcs).toBeUndefined()
})
it('Preghiera sulla reazione del Gruppo rettifica anche il bonus del leader', () => {
  const pcs = [p('a'), p('b', { classId: 'seraph', classState: { prayerDice: [{ id: 'die', value: 3 }] } })], req = request('group'), draft = prepareCooperation(pcs, req).draft!
  expect(draft.rolls[0].total).toBe(11)
  const done = settleCooperation(draft, pcs, 0, () => 0, { prayers: [{ ownerId: 'b', targetId: 'b', dieIds: ['die'], confirmed: true }] })
  expect(done.roll?.total).toBe(13); expect(done.rolls?.[1].success).toBe(true)
})
it('Poeta rettifica prima dei premi ordinari e non si aggiunge al dado Aiuto', () => {
  const pcs = [p('a', { classId: 'bard', subclass: 'Oratore' }), p('b')], draft = prepareCooperation(pcs, request()).draft!
  const done = settleCooperation(draft, pcs, 0, () => 0, { rollBenefits: [{ ownerId: 'a', kind: 'poet', value: 3, confirmed: true }] })
  expect(done.roll).toMatchObject({ total: 15, success: true }); expect(done.pcs?.[0].hope).toBe(3)
  const helped = prepareCooperation([pcs[1], { ...pcs[0], id: 'b' }], request('help')).draft
  expect(helped).toBeUndefined()
})

const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 1, environment: null, adversaries: [{ id: 'e', label: 'Bersaglio inventato', template: { ...blankAdversary(), hp: 8, stress: 4, difficulty: 10, major: 5, severe: 10 }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }] })
it('Focus del Ranger nel Combinato: paga il proprio attacco e diventa Focus solo se l’esito tenuto riesce', () => {
  const pcs = [p('a', { classId: 'ranger', subclass: '' }), p('b')], req = request(), combat = fight()
  req.actors[0] = { ...req.actors[0], attack: true, targetId: 'e', tactics: { ...NO_TACTICS, targetId: 'e', focusNew: true }, table: { hope: 10, fear: 4 } }
  const draft = prepareCooperation(pcs, req, () => 0, undefined, combat).draft!
  // 3 Speranze del Combinato e 1 di Focus, tutte dell'iniziatore
  expect(draft.pcs[0].hope).toBe(2)
  const done = settleCooperation(draft, pcs, 0, () => 0, {}, undefined, combat)
  expect(done.pcs?.[0].classState?.rangerFocus?.targetId).toBe('e')
  // il dado Aiuto non usa tattiche
  const help = request('help'); help.actors[1] = { ...help.actors[1], tactics: { ...NO_TACTICS, targetId: 'e', focusNew: true } }
  expect(prepareCooperation([pcs[1], { ...pcs[0], id: 'b' }], help, () => 0, undefined, combat).problem).toBeTruthy()
})
it('Nemesi scambia i Dualità del solo attacco contro il bersaglio prioritario', () => {
  const nemesis = { id: 'core:benefit:nemesis:e', name: 'Nemesi', source: 'prova', expires: 'manual' as const, conditions: [] }
  const pcs = [p('a', { effects: [nemesis] }), p('b')], req = request(), combat = fight()
  req.actors[0] = { ...req.actors[0], attack: true, targetId: 'e', nemesisSwap: true, table: { hope: 4, fear: 8 } }
  const draft = prepareCooperation(pcs, req, () => 0, undefined, combat).draft!
  expect(draft.rolls[0]).toMatchObject({ hope: 8, fear: 4, withHope: true })
  expect(prepareCooperation(pcs, { ...req, actors: [{ ...req.actors[0], attack: undefined }, req.actors[1]] }, () => 0, undefined, combat).problem).toContain('Nemesi')
})
it('Contatti Affidabili: Speranza d20 nel tiro azione del partecipante, beneficio consumato', () => {
  const contact = { id: 'core:benefit:contact-conversation:x', name: 'Contatti', source: 'prova', expires: 'manual' as const, conditions: [] }
  const pcs = [p('a', { effects: [contact] }), p('b')], req = request()
  req.actors[0] = { ...req.actors[0], conversationD20: true, table: { hope: 18, fear: 4 } }
  const draft = prepareCooperation(pcs, req, () => 0).draft!
  expect(draft.rolls[0]).toMatchObject({ hope: 18, total: 22 })
  expect(draft.pcs[0].effects?.some((e) => e.id === contact.id)).toBe(false)
  expect(prepareCooperation([p('a'), p('b')], req, () => 0).problem).toContain('Contatti')
})
