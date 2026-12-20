import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { AdversaryInstance, PC } from '../types.ts'
import { challengeAvailable, classRollAdvantage, experiencePlan, NO_EXPERIENCE_MODES, warMagicDice } from './classRoll.ts'
import { rollDuality } from './dice.ts'
import { rerollFocusDice } from './coreTactics.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), classId: 'wizard', subclass: 'Scuola della Conoscenza', experiences: [{ name: 'Esperienza inventata', bonus: 2 }, { name: 'Seconda inventata', bonus: 3 }], ...patch })

describe('privilegi applicati al tiro', () => {
  it('Iniziato paga Stress e raddoppia solo le Esperienze scelte per quel costo', () => {
    expect(experiencePlan(hero(), [0, 1], [], { ...NO_EXPERIENCE_MODES, stressKeys: ['pc:0'] })).toMatchObject({ hope: 1, stress: 1, bonus: 7 })
    expect(experiencePlan(hero({ classId: 'warrior' }), [0], [], { stressKeys: ['pc:0'], mastery: {} }).problem).toBeTruthy()
    expect(experiencePlan(hero(), [0, 0], []).problem).toBeTruthy()
    expect(experiencePlan(hero(), [8], []).problem).toBeTruthy()
  })
  it('Padronanza Affinata rende gratuito il costo Speranza, non il raddoppio di Iniziato', () => {
    const pc = hero({ subclassStage: 'mastery' })
    expect(experiencePlan(pc, [0], [], { stressKeys: [], mastery: { 'pc:0': 5 } })).toMatchObject({ hope: 0, stress: 0, bonus: 2 })
    expect(experiencePlan(pc, [0], [], { stressKeys: [], mastery: { 'pc:0': 4 } })).toMatchObject({ hope: 1, stress: 0, bonus: 2 })
    expect(experiencePlan(pc, [0], [], { stressKeys: ['pc:0'], mastery: { 'pc:0': 6 } })).toMatchObject({ hope: 0, stress: 1, bonus: 4 })
    expect(experiencePlan(hero(), [0], [], { stressKeys: [], mastery: { 'pc:0': 6 } }).problem).toBeTruthy()
    expect(experiencePlan(pc, [0], [], { stressKeys: [], mastery: { 'pc:0': 7 } }).problem).toBeTruthy()
  })
  it('i benefici applicabili al Ranger funzionano anche sulle Esperienze del compagno', () => {
    const pc = hero({ classId: 'ranger', subclass: 'Ferale', multiclass: { classId: 'wizard', subclass: 'Scuola della Conoscenza', spellcastTrait: 'knowledge' }, companion: { name: 'Animale inventato', species: 'specie inventata', experiences: [{ name: 'Ricerca inventata', bonus: 2 }], attack: 'Morso inventato', damageType: 'phy', stressMarked: 0, upgrades: [], viciousDie: 0, away: false } })
    expect(experiencePlan(pc, [0], [0], { stressKeys: ['companion:0'], mastery: {} })).toMatchObject({ hope: 1, stress: 1, bonus: 6 })
    expect(experiencePlan(pc, [], [0], { stressKeys: [], mastery: { 'companion:0': 6 } }).problem).toBeTruthy()
  })
  it('Raccogliere la Sfida richiede stadio e PF liberi, non diventa una regola globale dei d12', () => {
    const pc = hero({ classId: 'warrior', subclass: 'Chiamata del Coraggio', subclassStage: 'specialization', hpMarked: 4, hpMax: 6 })
    expect(challengeAvailable(pc)).toBe(true)
    expect(challengeAvailable({ ...pc, hpMarked: 3 })).toBe(false)
    expect(challengeAvailable({ ...pc, subclassStage: 'foundation' })).toBe(false)
    expect(challengeAvailable({ ...pc, classId: 'wizard', multiclass: { classId: 'warrior', subclass: 'Chiamata del Coraggio', spellcastTrait: '' } })).toBe(false)
    expect(rollDuality({ modifier: 0, advantage: 0, disadvantage: 0 }, () => 0.99).hope).toBe(12)
    expect(rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, hopeDie: 20 }, () => 0.99).hope).toBe(20)
  })
  it('Aria e Volto Celeste danno vantaggio solo al tratto e nello stato pertinente', () => {
    const druid = hero({ classId: 'druid', subclass: 'Custode degli Elementi', classState: { channel: { element: 'air' } } })
    expect(classRollAdvantage(druid, 'agility')).toHaveLength(1)
    expect(classRollAdvantage(druid, 'presence')).toHaveLength(0)
    const seraph = hero({ classId: 'seraph', subclass: 'Sentinella Alata', subclassStage: 'specialization', classState: { flying: true } })
    expect(classRollAdvantage(seraph, 'presence')).toHaveLength(1)
    expect(classRollAdvantage({ ...seraph, classState: { flying: false } }, 'presence')).toHaveLength(0)
  })
  it.each(['foundation', 'specialization', 'mastery'] as const)('Malia Vessante richiede Specializzazione o Maestria, stadio %s', (subclassStage) => {
    const pc = hero({ id: 'witch', classId: 'witch', subclass: 'Strega Liminale', subclassStage })
    const target = { marks: [{ kind: 'hexed' as const, pcId: pc.id }] }
    expect(classRollAdvantage(pc, 'knowledge', { attack: true, target })).toEqual(subclassStage === 'foundation' ? [] : ['Malia Vessante'])
  })
  it('Malia Vessante distingue attacco, bersaglio e proprietario della Maledizione', () => {
    const pc = hero({ id: 'witch', classId: 'witch', subclass: 'Strega Liminale', subclassStage: 'specialization' })
    const own: Pick<AdversaryInstance, 'marks'> = { marks: [{ kind: 'hexed', pcId: pc.id }, { kind: 'hexed', pcId: pc.id }] }
    const before = structuredClone({ pc, own })
    expect(classRollAdvantage(pc, 'strength', { attack: true, target: own })).toEqual(['Malia Vessante'])
    expect(classRollAdvantage(pc, 'knowledge', { attack: false, target: own })).toEqual([])
    expect(classRollAdvantage(pc, 'knowledge')).toEqual([])
    for (const target of [undefined, null, {}, { marks: [] }, { marks: [{ kind: 'hexed' as const, pcId: 'other' }] }, { marks: [{ kind: 'hexed' as const }] }, { marks: [{ kind: 'markedForDeath' as const, pcId: pc.id }] }]) {
      expect(classRollAdvantage(pc, 'knowledge', { attack: true, target })).toEqual([])
    }
    expect({ pc, own }).toEqual(before)
  })
  it('Malia Vessante riconosce gli alias ma non la Strega Lunare né la sola Base di multiclasse', () => {
    const pc = hero({ id: 'witch', classId: 'witch', subclass: 'Siepe', subclassStage: 'mastery' })
    const context = { attack: true, target: { marks: [{ kind: 'hexed' as const, pcId: pc.id }] } }
    expect(classRollAdvantage(pc, 'agility', context)).toEqual(['Malia Vessante'])
    expect(classRollAdvantage({ ...pc, subclass: 'Strega Lunare' }, 'agility', context)).toEqual([])
    expect(classRollAdvantage({ ...pc, classId: 'wizard', subclass: 'Scuola della Conoscenza', multiclass: { classId: 'witch', subclass: 'Strega Liminale', spellcastTrait: 'knowledge' } }, 'agility', context)).toEqual([])
  })
  it('i d10 della Guerra seguono lo stadio effettivo, anche in multiclasse', () => {
    const pc = hero({ subclass: 'Scuola della Guerra', subclassStage: 'mastery' })
    expect(warMagicDice(pc)).toBe(3)
    expect(warMagicDice({ ...pc, coreRules: 'manual' })).toBe(0)
    expect(warMagicDice({ ...pc, subclassStage: 'specialization' })).toBe(2)
    expect(warMagicDice({ ...pc, classId: 'ranger', multiclass: { classId: 'wizard', subclass: 'Scuola della Guerra', spellcastTrait: 'knowledge' } })).toBe(1)
  })
  it('un rilancio Focus conserva le facce eccezionali di entrambi i Dualità', () => {
    const first = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, hopeDie: 20, fearDie: 20, difficulty: 40, table: { hope: 1, fear: 2 } })
    expect(rerollFocusDice(first, undefined, () => 0.99)).toMatchObject({ hope: 20, fear: 20, crit: true, success: true })
  })
})
