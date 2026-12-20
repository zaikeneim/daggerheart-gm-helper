import { expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { prepareCooperation, type CooperativeActor, type CooperationRequest } from './cooperation.ts'

const pc = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, hope: 4, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, ...patch })
const actor = (id: string): CooperativeActor => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, table: { hope: 8, fear: 3 } })
const req = (actors: CooperativeActor[], mode: CooperationRequest['mode'] = 'group'): CooperationRequest => ({ mode, actors, difficulty: 12, confirmed: true })
const air = () => pc('a', { classId: 'druid', subclass: 'Custode degli Elementi', classState: { channel: { element: 'air' } } })

it('la Sfida del Coraggio funziona dalla Specializzazione, senza richiedere Maestria', () => {
  const a = pc('a', { classId: 'warrior', subclass: 'Chiamata del Coraggio', subclassStage: 'specialization', hpMarked: 4 })
  const result = prepareCooperation([a, pc('b')], req([{ ...actor('a'), challenge: true, table: { hope: 19, fear: 3 } }, actor('b')]))
  expect(result.problem).toBeUndefined(); expect(result.draft!.rolls[0]).toMatchObject({ hope: 19, hopeSides: 20 })
})
it('una Sfida non disponibile è un errore prima di qualsiasi costo o dado, non un ripiego silenzioso', () => {
  const rng = vi.fn(() => 0.3)
  expect(prepareCooperation([pc('a'), pc('b')], req([{ ...actor('a'), challenge: true }, actor('b')], 'tag'), rng).draft).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})
it('Aria aggiunge vantaggio Agilità anche nel Gruppo, prima dei contributi delle reazioni', () => {
  const result = prepareCooperation([air(), pc('b')], req([{ ...actor('a'), table: { hope: 8, fear: 3, advantageDie: 5 } }, { ...actor('b'), table: { hope: 10, fear: 2 } }]))
  expect(result.draft?.rolls[0]).toMatchObject({ total: 17, advantageApplied: 5 })
})
it('Aria cancella uno svantaggio e conserva il dado Aiuto: le fonti non si sommano come bonus fissi', () => {
  const result = prepareCooperation([air(), pc('b')], req([{ ...actor('a'), disadvantage: 1, table: { hope: 8, fear: 3, advantageDie: 6 } }, { ...actor('b'), helpValue: 4 }], 'help'))
  expect(result.draft?.rolls[0]).toMatchObject({ total: 15, advantageApplied: 4 })
})
it('Volto Celeste dipende da Presenza, volo e Specializzazione, anche su una reazione alleata', () => {
  const wing = pc('b', { classId: 'seraph', subclass: 'Sentinella Alata', subclassStage: 'specialization', classState: { flying: true } })
  const r = req([actor('a'), { ...actor('b'), trait: 'presence', table: { hope: 5, fear: 3, advantageDie: 6 } }])
  expect(prepareCooperation([pc('a'), wing], r).draft?.rolls[1]).toMatchObject({ total: 14, success: true })
  expect(prepareCooperation([pc('a'), { ...wing, classState: { flying: false } }], r).draft?.rolls[1]).toMatchObject({ total: 8, success: false })
})
it('un dado di vantaggio mancante rifiuta il tiro prima di far pagare gli aiutanti', () => {
  const rng = vi.fn(() => 0.5)
  expect(prepareCooperation([air(), pc('b')], req([actor('a'), { ...actor('b'), helpValue: 4 }], 'help'), rng).draft).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})
it('il vantaggio ordinario in Aiuto si tira una volta sola, senza scartarlo per un secondo tiro nascosto', () => {
  const rng = vi.fn().mockReturnValueOnce(0.75).mockReturnValueOnce(0.05).mockReturnValueOnce(0.9).mockReturnValue(0)
  const result = prepareCooperation([pc('a'), pc('b')], req([{ ...actor('a'), table: undefined, advantage: 1 }, { ...actor('b'), helpValue: 4 }], 'help'), rng)
  expect(result.draft?.rolls[0]).toMatchObject({ hope: 10, fear: 1, advantageApplied: 6, total: 17 })
  expect(rng).toHaveBeenCalledTimes(3)
})
it('un vantaggio già incluso a mano può essere escluso dal calcolo di classe', () => {
  const result = prepareCooperation([air(), pc('b')], req([{ ...actor('a'), classAdvantage: false, disadvantage: 1 }, { ...actor('b'), helpValue: 4 }], 'help'))
  expect(result.draft?.rolls[0]).toMatchObject({ total: 11, advantageApplied: 0 })
})
