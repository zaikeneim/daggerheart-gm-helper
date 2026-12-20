import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { applyDowntimeMoves, downtimeSlots } from './downtime.ts'
import { classAction, classUses, CORE_COUNTER } from './classActions.ts'
import { applyPcEvent, safeEffects } from './effects.ts'

const hero = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: id, hpMax: 10, hpMarked: 9, armorMarked: 3, ...patch })
describe('interludi con destinatari', () => {
  it('usa il rango di chi cura e non di chi riceve; due cure si sommano senza perdere modifiche', () => {
    const pcs = [hero('Medico', { level: 5 }), hero('Ferito', { level: 1, unconscious: true })]
    const result = applyDowntimeMoves(pcs, ['Medico', 'Ferito'], { Medico: [{ key: 'wounds', targetId: 'Ferito', tableValue: 2 }, { key: 'wounds', targetId: 'Ferito', tableValue: 1 }] }, 'short')
    expect(result.pcs?.[0].hpMarked).toBe(9)
    expect(result.pcs?.[1]).toMatchObject({ hpMarked: 0, unconscious: false }) // (2+3)+(1+3)
    expect(pcs[1].hpMarked).toBe(9)
  })
  it('ripara un alleato, non redirige Stress e non modifica nessuno se una scelta è invalida', () => {
    const pcs = [hero('A'), hero('B')]
    expect(applyDowntimeMoves(pcs, ['A', 'B'], { A: [{ key: 'armor', targetId: 'B', tableValue: 1 }] }, 'short').pcs?.[1].armorMarked).toBe(1)
    const invalid = applyDowntimeMoves(pcs, ['A', 'B'], { A: [{ key: 'wounds', targetId: 'B' }, { key: 'stress', targetId: 'B' }] }, 'short', {}, () => { throw Error('non deve tirare') })
    expect(invalid.pcs).toBeUndefined()
    expect(invalid.problem).toContain('Solo curare PF')
    expect(applyDowntimeMoves(pcs, ['A'], { A: [{ key: 'wounds', targetId: 'B' }] }, 'long').problem).toBeTruthy()
  })
  it('il risveglio è del lungo, non del breve/interrotto e non resuscita', () => {
    const pcs = [hero('A', { unconscious: true }), hero('Morto', { unconscious: true, dead: true }), hero('Assente', { unconscious: true, spotlight: 3 })]
    expect(applyDowntimeMoves(pcs, ['A', 'Morto'], {}, 'long').pcs?.map((p) => p.unconscious)).toEqual([false, true, true])
    expect(applyDowntimeMoves(pcs, ['A'], {}, 'short').pcs?.[0].unconscious).toBe(true)
  })
  it('Eloquente concede una vera terza mossa; il riposo la usa ma non ricarica la sessione', () => {
    const pcs = [hero('Bardo', { classId: 'bard', subclass: 'Oratore', subclassStage: 'specialization' }), hero('Alleato')]
    const result = classAction(pcs, 'Bardo', { kind: 'eloquentRest', targetId: 'Alleato' }, () => 'bonus-inventato')
    const [bard, ally] = result.pcs!
    expect(downtimeSlots(ally)).toBe(3)
    expect(classUses(bard, CORE_COUNTER.eloquent)).toBe(0)
    expect(classAction(result.pcs!, 'Bardo', { kind: 'eloquentRest', targetId: 'Alleato' }, () => 'x').pcs).toBeUndefined()
    expect(applyDowntimeMoves(result.pcs!, ['Bardo', 'Alleato'], { Alleato: [{ key: 'prepare' }, { key: 'prepare' }, { key: 'prepare' }] }, 'long').pcs?.[1].hope).toBe(5)
    expect(downtimeSlots(applyPcEvent(ally, 'shortRest'))).toBe(2)
    expect(classUses(applyPcEvent(bard, 'longRest'), CORE_COUNTER.eloquent)).toBe(0)
    expect(applyDowntimeMoves(pcs, ['Bardo', 'Alleato'], { Alleato: [{ key: 'none' }, { key: 'none' }, { key: 'prepare' }] }, 'short').pcs).toBeUndefined()
    expect(safeEffects([{ id: 'x', name: 'Bonus inventato', expires: 'shortRest', restMoves: 99 }])[0].restMoves).toBe(4)
  })
  it('deroga GM con fonte obbligatoria; prepararsi insieme richiede un altro partecipante', () => {
    const pcs = [hero('A'), hero('B')]
    expect(applyDowntimeMoves(pcs, ['A'], { A: [{ key: 'prepareTogether' }] }, 'short').pcs).toBeUndefined()
    expect(applyDowntimeMoves(pcs, ['A', 'B'], { A: [{ key: 'prepareTogether' }], B: [{ key: 'prepareTogether' }] }, 'short').pcs?.map((p) => p.hope)).toEqual([4, 4])
    expect(applyDowntimeMoves(pcs, ['A'], {}, 'long', { A: { count: 1, source: '' } }).pcs).toBeUndefined()
    expect(applyDowntimeMoves(pcs, ['A'], { A: [{ key: 'none' }, { key: 'none' }, { key: 'prepare' }] }, 'long', { A: { count: 1, source: 'Eccezione inventata' } }).pcs?.[0].hope).toBe(3)
  })
})
