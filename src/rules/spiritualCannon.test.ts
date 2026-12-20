import { describe, expect, it } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/useStore.ts'
import { rollDamage } from './dice.ts'
import { prepareEntryExitRoll } from './entryExit.ts'
import { spiritualCannonAttack, spiritualCannonAvailable, prepareSpiritualCannon } from './spiritualCannon.ts'
import { spendPcCosts } from './effects.ts'

const artist = (patch: Partial<PC> = {}): PC => ({ ...newPc(), classId: 'brawler', subclass: 'Artista Marziale', subclassStage: 'specialization', coreRules: 'manual', proficiency: 2, hf: { focus: 2 }, ...patch })

describe('Cannone Spirituale', () => {
  it('richiede lo stadio acquisito, non basta il livello', () => {
    expect(spiritualCannonAvailable(artist({ level: 10, subclassStage: 'foundation' }))).toBe(false)
    expect(spiritualCannonAvailable(artist({ subclassStage: 'mastery' }))).toBe(true)
    expect(spiritualCannonAvailable(artist({ subclass: 'Juggernaut' }))).toBe(false)
  })
  it('non eredita la Specializzazione dalla classe primaria in multiclasse', () => {
    const pc = artist({ classId: 'witch', subclass: 'Strega Liminale', subclassStage: 'mastery', multiclass: { classId: 'brawler', subclass: 'Artista Marziale', spellcastTrait: '' } })
    expect(spiritualCannonAttack(pc)).toBeNull()
    expect(prepareSpiritualCannon(pc, true, false, true).problem).toContain('Specializzazione')
  })
  it('usa Istinto effettivo, bonus attacco e Competenza, non Conoscenza o bonus Incantesimo', () => {
    const base = artist(), pc = { ...base, traits: { ...base.traits, instinct: 3, knowledge: 5 }, spellcastTrait: 'knowledge' as const,
      effects: [{ id: 'invented', name: 'Effetto inventato', source: 'custom', expires: 'manual' as const, conditions: [], modifiers: { proficiency: 1, attack: 2, traits: { instinct: 1 } } }] }
    expect(spiritualCannonAttack(pc)).toMatchObject({ trait: 'instinct', modifier: 6, damage: '3d20+3' })
  })
  it('il critico massimizza solo i dadi, non il +3', () => {
    const attack = spiritualCannonAttack(artist())!
    expect(rollDamage(attack.damage, true, () => 0)).toMatchObject({ rolls: [1, 1], bonusFromCrit: 40, modifier: 3, total: 45 })
  })
  it('prepara un solo Focus prima del tiro, senza mutare il PG o le altre risorse', () => {
    const pc = artist(), before = structuredClone(pc), out = prepareSpiritualCannon(pc, true, false, true)
    expect(out.problem).toBeUndefined(); expect(out.pc?.hf?.focus).toBe(1)
    expect(out.pc).toEqual({ ...before, hf: { ...before.hf, focus: 1 } }); expect(pc).toEqual(before)
  })
  it.each([0, -1, 0.5, Number.NaN])('rifiuta riserva Focus non spendibile %s senza cambiamenti', (focus) => {
    const pc = artist({ hf: { focus } }), before = structuredClone(pc)
    expect(prepareSpiritualCannon(pc, true, false, true).pc).toBeUndefined(); expect(pc).toEqual(before)
  })
  it.each([{ dead: true }, { unconscious: true }, { hpMarked: 6, hpMax: 6 }])('rifiuta PG incapace %o', (patch) => {
    expect(prepareSpiritualCannon(artist(patch), true, false, true).pc).toBeUndefined()
  })
  it('non permette anteprima gratuita, reazione o portata non confermata', () => {
    const pc = artist()
    expect(prepareSpiritualCannon(pc, true, false, false).problem).toContain('Applica')
    expect(prepareSpiritualCannon(pc, true, true, true).problem).toContain('reazione')
    expect(prepareSpiritualCannon(pc, false, false, true).problem).toContain('avversario')
  })
  it('le preparazioni composte non lasciano pagamenti se una seconda richiesta fallisce', () => {
    const pc = artist({ hope: 0 }), paid = prepareSpiritualCannon(pc, true, false, true).pc!
    expect(spendPcCosts(paid, { hope: 1 }, 0).pc).toBeUndefined()
    expect(prepareEntryExitRoll(paid, 'missing').pc).toBeUndefined()
    expect(pc.hf?.focus).toBe(2); expect(pc.hope).toBe(0)
  })
  it('non inventa un limite per riposo: può pagare di nuovo se resta Focus', () => {
    const first = prepareSpiritualCannon(artist(), true, false, true).pc!
    const second = prepareSpiritualCannon(first, true, false, true).pc!
    expect(second.hf?.focus).toBe(0); expect(prepareSpiritualCannon(second, true, false, true).pc).toBeUndefined()
  })
})
