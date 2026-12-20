import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { coreIdentityPatch } from './coreBonuses.ts'
import { currentAncestryKey } from './heritage.ts'
import { buildSheetFile, readSheetFile, sanitizePc, withFreshIds } from './pcSheet.ts'
import { changeShapeshifter, configureShapeshifter } from './shapeshifter.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), name: 'Eroe inventato', ...patch })
const setup = (pc: PC, feature: 0 | 1) => {
  const out = configureShapeshifter(pc, feature)
  if (!out.pc) throw new Error(out.problem)
  return out.pc
}
const change = (pc: PC, ancestry: string, feature: 0 | 1) => {
  const out = changeShapeshifter(pc, { ancestry, feature }, [])
  if (!out.pc) throw new Error(out.problem)
  return out.pc
}

describe('base dei massimi del Mutaforma indipendente dai limiti visibili', () => {
  it('non perde PF passando dal massimo senza bonus al Gigante e tornando al privilegio inferiore', () => {
    const base = setup(hero({ hpMax: 12 }), 1)
    const giant = change(base, 'Gigante', 0)
    expect(giant.hpMax).toBe(12)
    expect(change(giant, 'Gigante', 1).hpMax).toBe(12)
    const off = { ...giant, ...coreIdentityPatch(giant, { hf: { ...giant.hf, transformation: null } }) }
    const again = setup(off, 1)
    expect(again.hpMax).toBe(12)
    expect(again.hf?.coreTrackBase?.hp).toBe(12)
  })

  it('non perde Stress oltre il limite e conserva anche la base zero al limite inferiore', () => {
    const upper = setup(hero({ ancestry: 'Gigante', hpMax: 1, stressMax: 12 }), 0)
    expect(upper.hf?.coreTrackBase?.hp).toBe(0)
    const lower = change(upper, 'Gigante', 1)
    expect(lower.hpMax).toBe(1)
    expect(change(lower, 'Gigante', 0).hpMax).toBe(1)
    const human = change(lower, 'Umano', 0)
    expect(human.stressMax).toBe(12)
    expect(change(human, 'Umano', 1).stressMax).toBe(12)
  })

  it('aggiorna la base dichiarata da modifiche esplicite ai massimi e avanzamenti, anche a trasformazione spenta', () => {
    const giant = change(setup(hero(), 1), 'Gigante', 0)
    const edited = { ...giant, ...coreIdentityPatch(giant, { hpMax: 10, stressMax: 9 }) }
    expect(edited.hf?.coreTrackBase).toEqual({ hp: 9, stress: 9 })
    expect(change(edited, 'Gigante', 1).hpMax).toBe(9)
    const off = { ...edited, ...coreIdentityPatch(edited, { hf: { ...edited.hf, transformation: null } }) }
    const advanced = { ...off, ...coreIdentityPatch(off, { hpMax: 11 }) }
    expect(setup(advanced, 1).hpMax).toBe(10)
  })

  it('i bonus della sottoclasse saturati non consumano la base al cambio di classe', () => {
    const giant = change(setup(hero({ hpMax: 12 }), 1), 'Gigante', 0)
    const wizard = { ...giant, ...coreIdentityPatch(giant, { classId: 'wizard', subclass: 'Scuola della Guerra' }) }
    expect(wizard).toMatchObject({ hpMax: 12, hf: { coreTrackBase: { hp: 12 } } })
    const lower = change(wizard, 'Gigante', 1)
    const warrior = { ...lower, ...coreIdentityPatch(lower, { classId: 'warrior', subclass: 'Chiamata del Coraggio' }) }
    expect(warrior.hpMax).toBe(12)
  })

  it('un massimo davvero modificato insieme alla classe dichiara il totale con i bonus precedenti', () => {
    const active = setup(hero(), 1)
    const wizard = { ...active, ...coreIdentityPatch(active, { hpMax: 8, classId: 'wizard', subclass: 'Scuola della Guerra' }) }
    expect(wizard).toMatchObject({ hpMax: 9, hf: { coreTrackBase: { hp: 8 } } })
    const withoutBonus = { ...wizard, ...coreIdentityPatch(wizard, { classId: 'warrior', subclass: 'Chiamata del Coraggio' }) }
    expect(withoutBonus.hpMax).toBe(8)
  })

  it('passare al manuale e tornare all’automatico conserva la base se non si cambiano i dati meccanici', () => {
    const capped = change(setup(hero({ hpMax: 12 }), 1), 'Gigante', 0)
    const manual = { ...capped, ...coreIdentityPatch(capped, { coreRules: 'manual' }) }
    const noted = { ...manual, ...coreIdentityPatch(manual, { hpMarked: 2, notes: 'Nuova storia', community: 'Nomade' }) }
    const automatic = { ...noted, ...coreIdentityPatch(noted, { coreRules: 'automatic', hpMax: noted.hpMax, stressMax: noted.stressMax }) }
    expect(automatic.hf?.coreTrackBase).toEqual(capped.hf?.coreTrackBase)
    expect(change(automatic, 'Gigante', 1).hpMax).toBe(12)
  })

  it('un massimo o identità modificati manualmente invalidano solo il tracking e il nuovo automatico usa la dichiarazione attuale', () => {
    const capped = change(setup(hero({ hpMax: 12, hf: { focus: 3, feedTokens: 4 } }), 1), 'Gigante', 0)
    const manual = { ...capped, ...coreIdentityPatch(capped, { coreRules: 'manual' }) }
    const edited = { ...manual, ...coreIdentityPatch(manual, { hpMax: 10 }) }
    expect(edited.hf?.coreTrackBase).toBeUndefined()
    expect(edited).toMatchObject({ hpMax: 10, hf: { focus: 3, feedTokens: 4, shapeshifter: manual.hf?.shapeshifter } })
    const automatic = { ...edited, ...coreIdentityPatch(edited, { coreRules: 'automatic' }) }
    expect(change(automatic, 'Gigante', 1).hpMax).toBe(9)
    const classEdited = { ...manual, ...coreIdentityPatch(manual, { classId: 'wizard', subclass: 'Scuola della Guerra' }) }
    expect(classEdited.hf?.coreTrackBase).toBeUndefined()
    expect(classEdited.hpMax).toBe(12)
    const off = { ...manual, ...coreIdentityPatch(manual, { hf: { ...manual.hf, transformation: null } }) }
    expect(off.hf?.coreTrackBase).toBeUndefined()
    expect(off.hpMax).toBe(12)
  })

  it('non inventa la base di una vecchia casella massima con bonus potenzialmente saturato', () => {
    const legacy = hero({ stressMax: 12, hf: { transformation: 'shapeshifter' } })
    const missing = configureShapeshifter(legacy, 1, 'legacy')
    expect(missing.pc).toBeUndefined()
    expect(missing.requiredNumericBase).toEqual(['stress'])
    expect(configureShapeshifter(legacy, 1, 'legacy', { stress: 12 }).pc?.stressMax).toBe(12)
    expect(configureShapeshifter(legacy, 1, 'legacy', { stress: 11 }).pc?.stressMax).toBe(11)
    expect(configureShapeshifter(legacy, 1, 'alreadyAdjusted').pc?.stressMax).toBe(12)
    expect(configureShapeshifter(legacy, 0, 'alreadyAdjusted').requiredNumericBase).toEqual(['stress'])
  })

  it('una Maschera importata valida ma senza base può registrare solo il valore ambiguo prima del riposo', () => {
    const imported = hero({ ancestry: 'Gigante', hpMax: 12, stressMax: 6, hf: { transformation: 'shapeshifter', shapeshifter: { ancestry: 'Gigante', feature: 0 } } })
    expect(changeShapeshifter(imported, { ancestry: 'Gigante', feature: 1 }, []).requiredNumericBase).toEqual(['hp'])
    expect(configureShapeshifter(imported, 0).requiredNumericBase).toEqual(['hp'])
    const repaired = configureShapeshifter(imported, 0, undefined, { hp: 12 }).pc!
    expect(change(repaired, 'Gigante', 1).hpMax).toBe(12)
  })

  it('salvataggio, copia e schede pulite o condivisibili mantengono la base senza toccare i PG manuali', () => {
    const capped = change(setup(hero({ hpMax: 12 }), 1), 'Gigante', 0)
    for (const mode of ['complete', 'shareable'] as const) for (const clean of [false, true]) {
      const read = readSheetFile(JSON.parse(JSON.stringify(buildSheetFile([capped], { mode, clean, includeNotes: false })))).pcs[0]
      expect(change(withFreshIds(read), 'Gigante', 1).hpMax).toBe(12)
    }
    const manual = setup(hero({ coreRules: 'manual', hpMax: 12, stressMax: 12 }), 0)
    expect(manual.hf?.coreTrackBase).toBeUndefined()
    expect(change(manual, 'Gigante', 1)).toMatchObject({ hpMax: 12, stressMax: 12 })
  })

  it('le riserve e le note non riconciliano i valori e basi importate malformate non vengono usate', () => {
    const capped = change(setup(hero({ hpMax: 12 }), 1), 'Gigante', 0)
    expect(coreIdentityPatch(capped, { notes: 'Nuova storia' })).toEqual({ notes: 'Nuova storia' })
    expect(coreIdentityPatch(capped, { hf: { ...capped.hf, focus: 2 } })).toEqual({ hf: { ...capped.hf, focus: 2 } })
    const malformed = { ...capped, hf: { ...capped.hf, coreTrackBase: { hp: NaN, stress: 6 } } }
    expect(changeShapeshifter(malformed, { ancestry: currentAncestryKey(malformed), feature: 1 }, []).requiredNumericBase).toEqual(['hp'])
    const imported = sanitizePc(malformed)
    if (typeof imported === 'string') throw new Error(imported)
    expect(imported.hf?.coreTrackBase).toBeUndefined()
  })
})
