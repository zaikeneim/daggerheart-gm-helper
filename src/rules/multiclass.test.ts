import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { applyLevelUp, levelUpProblems } from './leveling.ts'
import { isDruid } from './beastform.ts'
import { isBeastbound } from './companion.ts'
import { availableCards } from './equipment.ts'
import type { PC, DomainCard } from '../types.ts'
import { spellcastChoices } from './classAccess.ts'
import { pcStats } from './equipment.ts'
import { useStore } from '../store/useStore.ts'
import { buildSheetFile, readSheetFile, sanitizePc } from './pcSheet.ts'

const pc = (): PC => ({ ...newPc(), level: 4 })
const picks = [{ tier: 3 as const, id: 'multiclass' as const }]
const choices = { newExperience: 'Esperienza inventata', traits: [], experiences: [], multiclass: { classId: 'druid' as const, domain: 'Sage', subclass: 'Custode degli Elementi', spellcastTrait: 'instinct' as const } }

describe('multiclasse effettivo', () => {
  it('registra la carta base e abilita la Forma Bestiale senza cambiare classe primaria', () => {
    const p = pc()
    const { patch } = applyLevelUp(p, picks, choices)
    expect(patch.multiclass).toEqual({ classId: 'druid', subclass: 'Custode degli Elementi', spellcastTrait: 'instinct' })
    expect(patch.spellcastTrait).toBe('instinct')
    const after = { ...p, ...patch }
    expect(after.classId).toBe('warrior')
    expect(after.hpMax).toBe(p.hpMax)
    expect(isDruid(after)).toBe(true)
  })
  it('rifiuta un dominio già noto anche se appartiene alla nuova classe', () => {
    expect(levelUpProblems(pc(), picks, { ...choices, multiclass: { classId: 'ranger', domain: 'Bone', subclass: 'Ferale', spellcastTrait: 'agility' } }).join(' ')).toContain('già')
  })
  it('abilita il compagno quando Ferale è la seconda sottoclasse', () => {
    const p = { ...pc(), multiclass: { classId: 'ranger' as const, subclass: 'Ferale', spellcastTrait: 'agility' as const } }
    expect(isBeastbound(p)).toBe(true)
  })
  it('limita a metà livello soltanto le carte del nuovo dominio', () => {
    const cards = (['Blade', 'Sage'] as const).flatMap((domain) => [3, 4, 5].map((level): DomainCard => ({ id: `${domain}-${level}`, name: 'Carta inventata', source: 'custom', domain, level, type: 'Ability', recallCost: 0, text: '' })))
    expect(availableCards({ ...pc(), level: 5, multiclassDomain: 'Sage' }, cards, []).map((x) => x.card.id)).toEqual(['Blade-3', 'Sage-3', 'Blade-4', 'Blade-5'])
  })
  it('conserva entrambi i tratti anche se quello preferito è della seconda classe', () => {
    const p = { ...pc(), classId: 'wizard' as const, subclass: 'Scuola della Conoscenza', spellcastTrait: 'knowledge' as const }
    const { patch } = applyLevelUp(p, picks, choices)
    const after = { ...p, ...patch }
    expect(after.spellcastTrait).toBe('instinct')
    expect(spellcastChoices(after)).toEqual(['knowledge', 'instinct'])
    const file = buildSheetFile([after], { mode: 'complete', clean: false, includeNotes: true })
    expect(spellcastChoices(readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0])).toEqual(['knowledge', 'instinct'])
  })
  it('non sceglie da solo la carta base di una vecchia scheda con solo il dominio', () => {
    const p = sanitizePc({ ...pc(), multiclassDomain: 'Sage', advancements: [{ id: 'multiclass', tier: 3, level: 5, note: 'druid' }] }) as PC
    expect(p.multiclass).toBeUndefined()
    expect(isDruid(p)).toBe(false)
    expect(p.multiclassDomain).toBe('Sage')
  })
  it('valida livello, dominio della nuova classe, sottoclasse e avanzamenti disponibili', () => {
    expect(levelUpProblems({ ...pc(), level: 3 }, picks, choices).join(' ')).toContain('livello 5')
    expect(levelUpProblems(pc(), picks, { ...choices, multiclass: { ...choices.multiclass, domain: 'Splendor' } }).join(' ')).toContain('dominio della nuova classe')
    expect(levelUpProblems(pc(), picks, { ...choices, multiclass: { ...choices.multiclass, subclass: '' } }).join(' ')).toContain('sottoclasse base')
    const p = { ...pc(), level: 8, advancements: [{ id: 'multiclass' as const, tier: 3 as const, level: 5 }] }
    expect(levelUpProblems(p, [{ tier: 4, id: 'multiclass' }], choices).join(' ')).toContain('non è disponibile')
  })
  it('la seconda sottoclasse ha soltanto il bonus base, non gli stadi della primaria', () => {
    const p = { ...pc(), subclassStage: 'mastery' as const, multiclass: { classId: 'guardian' as const, subclass: 'Valoroso', spellcastTrait: '' as const } }
    expect(pcStats(p).major).toBe(pcStats(pc()).major + 1)
  })
  it('registra una sola volta il bonus di Stress della seconda sottoclasse', () => {
    useStore.getState().resetAll()
    const s = useStore.getState(), id = s.addPc(), baseStress = useStore.getState().pcs[0].stressMax
    const patch = { multiclass: { classId: 'guardian' as const, subclass: 'Vendicatore', spellcastTrait: '' as const } }
    s.updatePc(id, patch)
    s.updatePc(id, patch)
    expect(useStore.getState().pcs[0].stressMax).toBe(baseStress + 1)
  })
})
