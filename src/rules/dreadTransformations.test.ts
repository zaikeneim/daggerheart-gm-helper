import { expect, it } from 'vitest'
import type { Combat, PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { hfOf } from './hopeFear.ts'
import { DREAD_ADVANCED_SPELLS, payAndRollDreadSpell, resolveDreadSpell, type DreadAdvancedMechanic, type DreadSpellResolution, type DreadSpellStart } from './dreadSpells.ts'

/** Incantatore inventato con carta Terrore sintetica: il testo non è del manuale. */
const owner = (mechanic: DreadAdvancedMechanic, transformation: 'demigod' | 'vampire' | null, feedTokens = 0): PC => {
  const meta = DREAD_ADVANCED_SPELLS[mechanic]
  const card: PcDomainCard = { id: 'card', card: { id: 'synthetic', name: meta.name, level: meta.level, type: 'Spell', domain: 'Dread', recallCost: meta.recall, text: 'Testo di prova inventato.', source: 'import' }, inLoadout: true, exhausted: false, tokens: 0, mechanic }
  const base: PC = { ...newPc(), id: 'p', name: 'Incantatore inventato', classId: 'wizard', subclass: '', spellcastTrait: 'knowledge', level: 9, coreRules: 'manual', traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 2 }, proficiency: 2, hpMax: 6, hpMarked: 3, stressMax: 6, stressMarked: 0, hope: 5, resources: [], effects: [], classState: {}, domainCards: [card] }
  return { ...base, hf: { ...hfOf(base), transformation, feedTokens } }
}
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 1, environment: null, adversaries: ['a'].map((id) => ({ id, label: `Avversario ${id}`, template: { ...blankAdversary(), hp: 8, stress: 6, difficulty: 10, major: 5, severe: 10 }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' })) })
const start = (patch: Partial<DreadSpellStart> = {}): DreadSpellStart => ({ id: 'event', pcId: 'p', mechanic: 'dread-withering-bolt', targetIds: ['a'], confirmed: true, rangeConfirmed: true, trait: 'knowledge', modifier: 0, advantage: 0, disadvantage: 0, experiences: [], table: { hope: 8, fear: 4 }, ...patch })
const resolution = (patch: Partial<DreadSpellResolution> = {}): DreadSpellResolution => ({ confirmed: true, spend: 1, applyEffect: true, targets: [{ id: 'a', resistance: 'none' }], splashIds: [], splashConfirmed: false, ...patch })

it('Terrore: il Semidio aggiunge +1 al Tiro Incantesimo, il Vampiro senza gettoni ha svantaggio', () => {
  const plain = payAndRollDreadSpell([owner('dread-withering-bolt', null)], [owner('dread-withering-bolt', null)], fight(), start(), () => 0)
  const blessed = owner('dread-withering-bolt', 'demigod')
  const demigod = payAndRollDreadSpell([blessed], [blessed], fight(), start(), () => 0)
  expect(demigod.pcs![0].classState!.dreadSpells!.pending!.roll!.total).toBe(plain.pcs![0].classState!.dreadSpells!.pending!.roll!.total + 1)
  const starving = owner('dread-withering-bolt', 'vampire', 0)
  expect(payAndRollDreadSpell([starving], [starving], fight(), start(), () => 0).problem).toContain('d6')
  const withDie = payAndRollDreadSpell([starving], [starving], fight(), start({ table: { hope: 8, fear: 4, advantageDie: 3 } }), () => 0)
  expect(withDie.pcs![0].classState!.dreadSpells!.pending!.roll!.advantageApplied).toBe(-3)
})

it('Terrore: Fardello della Divinità obbligatorio sul fallimento, Stress o Paura una sola volta', () => {
  const pc = owner('dread-withering-bolt', 'demigod')
  const begun = payAndRollDreadSpell([pc], [pc], fight(), start({ table: { hope: 2, fear: 3 } }), () => 0)
  expect(begun.pcs![0].classState!.dreadSpells!.pending!.roll!.success).toBe(false)
  const finish = (patch: Partial<DreadSpellResolution>) => resolveDreadSpell(begun.pcs!, begun.pcs!, begun.combat!, 'p', resolution({ failurePayment: 'hope', ...patch }), () => 0)
  expect(finish({}).problem).toContain('Fardello')
  const fear = finish({ burden: 'fear' })
  expect(fear.problem).toBeUndefined()
  expect(fear.fearDelta).toBe(2)
  expect(fear.pcs![0].stressMarked).toBe(0)
  const stress = finish({ burden: 'stress' })
  expect(stress.fearDelta).toBe(1)
  expect(stress.pcs![0].stressMarked).toBe(1)
  // un successo non chiede il Fardello
  const won = payAndRollDreadSpell([pc], [pc], fight(), start(), () => 0)
  expect(resolveDreadSpell(won.pcs!, won.pcs!, won.combat!, 'p', resolution({ damageDice: [6, 6] }), () => 0).problem).toBeUndefined()
})
