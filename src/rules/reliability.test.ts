import { beforeEach, describe, expect, it } from 'vitest'
import { newPc, useStore } from '../store/useStore.ts'
import type { DomainCard, Weapon } from '../types.ts'
import { pcStats, refreshesOn, weaponAttack } from './equipment.ts'
import { applyLevelUp, levelUpProblems, type LevelUpChoices, type Pick } from './leveling.ts'
import { shortRestsSinceLong } from './rest.ts'

const weapon: Weapon = { id: 'test', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, feature: '' }
const choices: LevelUpChoices = { newExperience: 'Prova', traits: [], experiences: [] }
const card = (id: string, text: string): DomainCard => ({ id, name: id, text, source: 'custom', type: 'Ability', domain: 'Bone', level: 1, recallCost: 0 })

beforeEach(() => useStore.getState().resetAll())

describe('regressioni audit: affidabilità', () => {
  it('un nuovo Umano parte con la casella Stress della sua origine', () => {
    expect(newPc().stressMax).toBe(7)
  })

  it('Guerriero: bonus di livello solo ai danni fisici in modalità automatica', () => {
    const pc = { ...newPc(), level: 5, proficiency: 3 }
    expect(weaponAttack(pc, weapon).damage).toBe('3d8+7')
    expect(weaponAttack(pc, { ...weapon, damageType: 'mag' }).damage).toBe('3d8+2')
  })

  it('Valoroso: i bonus permanenti dei tre stadi si accumulano', () => {
    const pc = { ...newPc(), classId: 'guardian' as const, subclass: 'Valoroso' }
    expect(pcStats(pc).major).toBe(7)
    expect(pcStats({ ...pc, subclassStage: 'specialization' }).major).toBe(9)
    expect(pcStats({ ...pc, subclassStage: 'mastery' }).major).toBe(12)
  })

  it.each(['hp', 'stress'] as const)('non consente di superare il limite di %s', (id) => {
    const pc = { ...newPc(), level: 7, hpMax: 12, stressMax: 12 }
    const picks: Pick[] = [{ tier: 3, id }, { tier: 3, id: 'evasion' }]
    expect(levelUpProblems(pc, picks, choices).join(' ')).toContain('12')
    expect(() => applyLevelUp(pc, picks, choices)).toThrow()
  })

  it('conta il diario dal più recente, come viene scritto da addLog', () => {
    const s = useStore.getState()
    s.addLog('rest', 'Riposo breve: precedente')
    s.addLog('rest', 'Riposo lungo: separatore')
    s.addLog('rest', 'Riposo breve: uno')
    s.addLog('rest', 'Riposo breve interrotto: nessun beneficio')
    s.addLog('rest', 'Riposo breve (riposo lungo interrotto): due')
    expect(shortRestsSinceLong(useStore.getState().log)).toBe(2)
    s.addLog('rest', 'Interludio esteso: concluso')
    expect(shortRestsSinceLong(useStore.getState().log)).toBe(0)
  })

  it('la nuova sessione ricarica solo gli utilizzi per sessione, non per riposo', () => {
    const id = useStore.getState().addPc()
    const cards = [card('session', 'Una volta per sessione, inventate un dettaglio.'), card('long', 'Una volta per riposo lungo, fate un gesto.'), card('rest', 'Once per rest, do a thing.'), card('unknown', 'Effetto annotato manualmente.')]
    useStore.getState().updatePc(id, { domainCards: cards.map((c) => ({ id: c.id, card: c, inLoadout: true, exhausted: true, tokens: 2 })) })
    useStore.getState().newSession()
    expect(useStore.getState().pcs[0].domainCards.map((d) => d.exhausted)).toEqual([false, true, true, true])
    expect(useStore.getState().pcs[0].domainCards.map((d) => d.tokens)).toEqual([2, 2, 2, 2])
    expect(refreshesOn(cards[1].text, 'session')).toBe(false)
  })

  it('guadagnare Speranza fuori da un tiro non costa Stress al Lupo Mannaro', () => {
    const id = useStore.getState().addPc()
    useStore.getState().updatePcHf(id, { transformation: 'werewolf', wolfForm: true })
    useStore.getState().markPc(id, 'hope', 1, 'premio narrativo')
    expect(useStore.getState().pcs[0].stressMarked).toBe(0)
  })
})
