import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { coreIdentityPatch, coreTrackBonuses } from './coreBonuses.ts'
import { pcStats, weaponAttack } from './equipment.ts'
import { sanitizePc } from './pcSheet.ts'

describe('bonus core e compatibilità delle schede', () => {
  it('cambia origine senza perdere gli avanzamenti o sommare due volte', () => {
    const pc = { ...newPc(), stressMax: 9 }
    const first = { ...pc, ...coreIdentityPatch(pc, { ancestry: 'Nano' }) }
    expect(first.stressMax).toBe(8)
    const human = { ...first, ...coreIdentityPatch(first, { ancestry: 'Umano' }) }
    expect(human.stressMax).toBe(9)
    expect(coreIdentityPatch(human, { ancestry: 'Umano' }).stressMax).toBe(9)
  })

  it('origine mista: conta solo il privilegio scelto', () => {
    const pc = newPc()
    const heritage: NonNullable<typeof pc.heritage> = { ancestry: { mode: 'mixed', ancestries: ['Umano', 'Gigante'], firstFrom: 'Gigante', secondFrom: 'Umano', features: [{ name: 'Primo', text: '', source: 'Gigante' }, { name: 'Secondo', text: '', source: 'Umano' }], notes: '' }, community: { mode: 'standard', basis: '', feature: { name: '', text: '', source: '' }, others: '', notes: '' } }
    expect(coreTrackBonuses({ ...pc, heritage })).toEqual({ hp: 1, stress: 0 })
  })

  it('passaggio a Vendicatore conserva e poi rimuove solo il proprio bonus Stress', () => {
    const pc = newPc()
    const guardian = { ...pc, ...coreIdentityPatch(pc, { classId: 'guardian', subclass: 'Vendicatore' }) }
    expect(guardian.stressMax).toBe(8)
    expect(coreIdentityPatch(guardian, { subclass: 'Valoroso' }).stressMax).toBe(7)
  })

  it('PG precedenti e schede importate restano manuali e non cambiano valori', () => {
    const raw = { ...newPc(), name: 'Persona inventata', coreRules: undefined, classId: 'guardian', subclass: 'Valoroso', stressMax: 8 }
    const pc = sanitizePc(raw)
    if (typeof pc === 'string') throw new Error(pc)
    expect(pc.coreRules).toBe('manual')
    expect(pc.stressMax).toBe(8)
    expect(pcStats(pc).major).toBe(pc.armor!.baseMajor + pc.level)
    expect(coreIdentityPatch(pc, { ancestry: 'Nano' })).toEqual({ ancestry: 'Nano' })
    expect(weaponAttack({ ...newPc(), coreRules: undefined }, { id: 'a', source: 'custom', name: 'Prova', category: 'primary', tier: 1, trait: 'Strength', damage: 'd6', damageType: 'phy', range: 'Melee', burden: 1, feature: '' }).damage).toBe('1d6')
  })
})
