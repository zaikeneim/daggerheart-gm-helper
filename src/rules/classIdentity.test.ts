import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { classAction, classUses, CORE_COUNTER } from './classActions.ts'
import { applyPcEvent, conditionsOf } from './effects.ts'
import { safeClassState } from './classState.ts'
import { cleanTableState } from './pcSheet.ts'
import { pcStats } from './equipment.ts'
import { coreIdentityPatch } from './coreBonuses.ts'

const hero = (classId: PC['classId']): PC => ({ ...newPc(), id: 'test', name: 'Eroe inventato', classId })
describe('identità delle classi core', () => {
  it('bonus condizionali con fonte, stadio effettivo e protezione delle schede manuali', () => {
    const wizard = { ...hero('wizard'), coreRules: 'automatic' as const, subclass: 'Scuola della Guerra', subclassStage: 'specialization' as const, proficiency: 3, hope: 2 }
    expect(pcStats(wizard).evasion - pcStats({ ...wizard, hope: 1 }).evasion).toBe(3)
    const rogue = { ...hero('rogue'), coreRules: 'automatic' as const, level: 5, subclass: 'Ombra Notturna', subclassStage: 'mastery' as const, conditions: ['vulnerable' as const] }
    expect(pcStats(rogue)).toMatchObject({ evasion: 13, damageBonus: 5 })
    expect(pcStats({ ...rogue, coreRules: 'manual' }).damageBonus).toBe(0)
    const primary = hero('wizard')
    expect(coreIdentityPatch(primary, { subclass: 'Scuola della Guerra' }).hpMax).toBe(primary.hpMax + 1)
    const mc = { ...wizard, classId: 'warrior' as const, multiclass: { classId: 'wizard' as const, subclass: 'Scuola della Guerra', spellcastTrait: 'knowledge' as const } }
    expect(pcStats(mc).evasion).toBe(pcStats({ ...mc, hope: 1 }).evasion)
  })
  it('Segni: scelta iniziale esplicita, premio una volta per tiro anche col doppio, cambio al lungo', () => {
    let pc = hero('wizard')
    expect(classAction([pc], pc.id, { kind: 'mysterySign', number: 13 }, () => 'id').pcs).toBeUndefined()
    pc = classAction([pc], pc.id, { kind: 'mysterySign', number: 4 }, () => 'id').pcs![0]
    expect(classAction([applyPcEvent(pc, 'session')], pc.id, { kind: 'mysterySign', number: 5 }, () => 'id').pcs).toBeUndefined()
    const reward = { kind: 'mysteryReward', rollId: 'tiro-1', hope: 4, fear: 4, benefit: 'hope' } as const
    const next = classAction([pc], pc.id, reward, () => 'id').pcs![0]
    expect(next.hope).toBe(pc.hope + 1)
    expect(classAction([next], pc.id, reward, () => 'id').pcs).toBeUndefined()
    expect(classAction([applyPcEvent(next, 'longRest')], pc.id, { kind: 'mysterySign', number: 5 }, () => 'id').pcs![0].classState?.mysterySign).toBe(5)
    expect(safeClassState({ mysterySign: 99, cloaked: 'true' })).not.toHaveProperty('mysterySign')
  })
  it('Ammantato ha causa propria: attaccare lo termina ma non cancella un Nascosto manuale', () => {
    const pc = { ...hero('rogue'), conditions: ['hidden' as const] }
    const next = classAction([pc], pc.id, { kind: 'cloak', active: true }, () => 'id').pcs![0]
    expect(next.classState?.cloaked).toBe(true)
    expect(applyPcEvent(next, 'scene').classState?.cloaked).toBe(true)
    expect(conditionsOf(next)).toContain('hidden')
    const after = applyPcEvent(next, 'attack')
    expect(after.classState?.cloaked).toBe(false)
    expect(after.conditions).toEqual(['hidden'])
    expect(cleanTableState(next).classState?.cloaked).toBe(false)
  })
  it('Passo d’Ombra paga Stress senza traboccamento e richiede la sottoclasse', () => {
    const pc = { ...hero('rogue'), subclass: 'Ombra Notturna' }
    expect(classAction([pc], pc.id, { kind: 'cloak', active: true, shadowStep: true }, () => 'id').pcs![0].stressMarked).toBe(1)
    expect(classAction([{ ...pc, stressMarked: pc.stressMax }], pc.id, { kind: 'cloak', active: true, shadowStep: true }, () => 'id').pcs).toBeUndefined()
  })
  it('Potere Grezzo sposta una carta reale, conserva i suoi segnalini e si ricarica solo al lungo', () => {
    const pc = hero('sorcerer')
    pc.domainCards = [{ id: 'a', card: { id: 'c', name: 'Carta inventata', source: 'custom', domain: 'Arcana', level: 3, type: 'Spell', recallCost: 1, text: 'Effetto inventato.' }, inLoadout: true, exhausted: true, tokens: 2 }]
    const next = classAction([pc], pc.id, { kind: 'rawPower', cardId: 'a', benefit: 'damage' }, () => 'id')
    expect(next.value).toBe(6)
    expect(next.pcs![0].domainCards[0]).toMatchObject({ inLoadout: false, exhausted: true, tokens: 2 })
    expect(classUses(applyPcEvent(next.pcs![0], 'shortRest'), CORE_COUNTER.rawPower)).toBe(0)
    expect(classUses(applyPcEvent(next.pcs![0], 'session'), CORE_COUNTER.rawPower)).toBe(0)
    expect(classUses(applyPcEvent(next.pcs![0], 'longRest'), CORE_COUNTER.rawPower)).toBe(1)
    expect(classAction([pc], pc.id, { kind: 'rawPower', cardId: 'assente', benefit: 'hope' }, () => 'id').pcs).toBeUndefined()
    expect(classAction([pc], pc.id, { kind: 'rawPower', cardId: 'a', benefit: 'hope' }, () => 'id').pcs![0].hope).toBe(5)
  })
})
