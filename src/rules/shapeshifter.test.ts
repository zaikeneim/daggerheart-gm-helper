import { describe, expect, it } from 'vitest'
import type { PrintedCard } from '../import/printedCards.ts'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { coreIdentityPatch } from './coreBonuses.ts'
import { availableCorePowers } from './corePowers.ts'
import { pcStats } from './equipment.ts'
import { fearConversionOptions } from './fearConversion.ts'
import { currentAncestryKey, hasAncestryFeature, heritageOf, shapeshifterMask } from './heritage.ts'
import { buildSheetFile, readSheetFile, sanitizePc, withFreshIds } from './pcSheet.ts'
import { damageProtectionOptions } from './incomingDamage.ts'
import { changeShapeshifter, configureShapeshifter, shapeshifterAncestryOptions } from './shapeshifter.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), name: 'Eroe inventato', ...patch })
const configured = (pc: PC, feature: 0 | 1): PC => {
  const result = configureShapeshifter(pc, feature)
  if (!result.pc) throw new Error(result.problem)
  return result.pc
}
const changed = (pc: PC, ancestry: string, feature: 0 | 1): PC => {
  const result = changeShapeshifter(pc, { ancestry, feature }, [])
  if (!result.pc) throw new Error(result.problem)
  return result.pc
}

describe('Mutaforma: una sola Maschera e passaggi numerici', () => {
  it('sceglie il privilegio iniziale senza duplicare lo Stress Umano, poi cambia usando il riposo', () => {
    const before = hero({ stressMax: 9, stressMarked: 9, hf: { focus: 3, feedTokens: 4 } })
    const upper = configured(before, 0)
    expect(upper.stressMax).toBe(9)
    expect(hasAncestryFeature(upper, 'Umano', 0)).toBe(true)
    expect(hasAncestryFeature(upper, 'Umano', 1)).toBe(false)
    expect(configureShapeshifter(upper, 0).pc).toBe(upper)
    expect(configureShapeshifter(upper, 1).problem).toMatch(/riposo/i)
    const lower = changed(upper, currentAncestryKey(upper), 1)
    expect(lower).toMatchObject({ stressMax: 8, stressMarked: 8, hf: { focus: 3, feedTokens: 4 } })
    expect(hasAncestryFeature(lower, 'Umano', 0)).toBe(false)
    expect(hasAncestryFeature(lower, 'Umano', 1)).toBe(true)
    expect(changed(lower, currentAncestryKey(lower), 0).stressMax).toBe(9)
    expect(before.stressMax).toBe(9)
    expect(before.hf).toEqual({ focus: 3, feedTokens: 4 })
  })

  it('conserva gli avanzamenti PF del Gigante e toglie solo il bonus non scelto', () => {
    const base = hero({ ancestry: 'Gigante', hpMax: 10, hpMarked: 10, stressMax: 6 })
    const lower = configured(base, 1)
    expect(lower).toMatchObject({ hpMax: 9, hpMarked: 9, stressMax: 6 })
    const upper = changed(lower, 'Gigante', 0)
    expect(upper.hpMax).toBe(10)
    expect(changed(upper, 'Gigante', 0).hpMax).toBe(10)
    const off = { ...lower, ...coreIdentityPatch(lower, { hf: { ...lower.hf, transformation: null } }) }
    expect(off.hpMax).toBe(10)
    expect(off.hf?.shapeshifter).toEqual(lower.hf?.shapeshifter)
    expect(hasAncestryFeature(off, 'Gigante', 0)).toBe(true)
    expect(hasAncestryFeature(off, 'Gigante', 1)).toBe(true)
  })

  it('i PG manuali conservano i numeri anche cambiando forma', () => {
    const before = hero({ coreRules: 'manual', hpMax: 9, hpMarked: 8, stressMax: 10, stressMarked: 9 })
    const next = changed(configured(before, 1), 'Gigante', 0)
    expect(next).toMatchObject({ hpMax: 9, hpMarked: 8, stressMax: 10, stressMarked: 9 })
  })

  it('una vecchia scheda senza scelta non riceve entrambi i privilegi e richiede la base numerica esplicita', () => {
    const legacy = hero({ stressMax: 9, hf: { transformation: 'shapeshifter', favor: 8 } })
    expect(hasAncestryFeature(legacy, 'Umano', 0)).toBe(false)
    expect(hasAncestryFeature(legacy, 'Umano', 1)).toBe(false)
    expect(configureShapeshifter(legacy, 1).problem).toMatch(/massimi/i)
    expect(configureShapeshifter(legacy, 1, 'legacy').pc?.stressMax).toBe(8)
    expect(configureShapeshifter(legacy, 1, 'alreadyAdjusted').pc?.stressMax).toBe(9)
    expect(configureShapeshifter(legacy, 0, 'alreadyAdjusted').pc?.stressMax).toBe(9)
    expect(legacy.hf).toEqual({ transformation: 'shapeshifter', favor: 8 })
    expect(configureShapeshifter(hero({ ancestry: '' }), 0).problem).toBeTruthy()
    const h = heritageOf(hero())
    expect(configureShapeshifter(hero({ heritage: { ...h, ancestry: { ...h.ancestry, ancestries: [] } } }), 0).problem).toBeTruthy()
  })

  it('le correzioni alle riserve non riconciliano una scheda storica e l’attivazione senza scelta è rifiutata', () => {
    const legacy = hero({ hf: { transformation: 'shapeshifter', focus: 2 } })
    const patch = { hf: { ...legacy.hf, focus: 3 } }
    expect(coreIdentityPatch(legacy, patch)).toEqual(patch)
    expect(coreIdentityPatch(hero(), { hf: { transformation: 'shapeshifter' } })).toEqual({})
    const active = configured(hero(), 0)
    expect(coreIdentityPatch(active, { ancestry: 'Gigante' })).toEqual({})
    expect(coreIdentityPatch(active, { hf: { ...active.hf, shapeshifter: { ancestry: 'Umano', feature: 1 } } })).toEqual({})
  })

  it('comunità e note del retaggio sospeso conservano i massimi; la sottoclasse cambia solo il proprio bonus', () => {
    const legacy = hero({ stressMax: 9, hf: { transformation: 'shapeshifter', favor: 8 } })
    const h = heritageOf(legacy)
    const patch = { community: 'Nomade', heritage: { ...h, ancestry: { ...h.ancestry, notes: 'Storia aggiornata' } } }
    const updated = { ...legacy, ...coreIdentityPatch(legacy, patch) }
    expect(updated).toMatchObject({ hpMax: legacy.hpMax, stressMax: 9, hf: legacy.hf, community: 'Nomade' })
    expect(updated.heritage?.ancestry.notes).toBe('Storia aggiornata')
    expect(coreIdentityPatch(legacy, { classId: 'guardian', subclass: 'Vendicatore' })).toMatchObject({ hpMax: legacy.hpMax, stressMax: 10 })
  })

  it('il retaggio misto conserva entrambi i testi e applica solo la posizione scelta', () => {
    const base = hero({ ancestry: 'Retaggio inventato' })
    const h = heritageOf(base)
    const mixed = hero({ ancestry: base.ancestry, heritage: { ...h, ancestry: { ...h.ancestry, mode: 'mixed', ancestries: ['Gigante', 'Aetheris'], firstFrom: 'Gigante', secondFrom: 'Aetheris' } }, hpMax: 8, stressMax: 6 })
    const upper = configured(mixed, 0)
    expect(hasAncestryFeature(upper, 'Gigante', 0)).toBe(true)
    expect(hasAncestryFeature(upper, 'Aetheris', 1)).toBe(false)
    const lower = changed(upper, currentAncestryKey(upper), 1)
    expect(lower.heritage).toBe(upper.heritage)
    expect(hasAncestryFeature(lower, 'Gigante', 0)).toBe(false)
    expect(hasAncestryFeature(lower, 'Aetheris', 1)).toBe(true)
    const narrated: PC = { ...upper, community: 'Nomade', heritage: { ...upper.heritage!, ancestry: { ...upper.heritage!.ancestry, notes: 'Nuova storia' } } }
    expect(shapeshifterMask(narrated)).not.toBeNull()
    expect(shapeshifterMask({ ...upper, heritage: { ...upper.heritage!, ancestry: { ...upper.heritage!.ancestry, firstFrom: 'Umano' } } })).toBeNull()
  })

  it('le origini personalizzate restano manuali e una scelta non segue privilegi cambiati', () => {
    const base = hero({ ancestry: 'Origine inventata' })
    const h = heritageOf(base)
    const custom = hero({ ancestry: base.ancestry, heritage: { ...h, ancestry: { ...h.ancestry, mode: 'custom', features: [{ name: 'Gigante', text: 'Primo inventato', source: '' }, { name: 'Umano', text: 'Secondo inventato', source: '' }] } } })
    const active = configured(custom, 1)
    expect(hasAncestryFeature(active, 'Umano', 1)).toBe(false)
    expect(changed(active, currentAncestryKey(active), 0).heritage).toBe(active.heritage)
    expect(shapeshifterMask({ ...active, heritage: { ...active.heritage!, ancestry: { ...active.heritage!.ancestry, features: [{ ...active.heritage!.ancestry.features[0], name: 'Altro privilegio' }, active.heritage!.ancestry.features[1]] } } })).toBeNull()
  })

  it('cambia a un’origine nota preservando comunità, riserve e dati non pertinenti', () => {
    const base = hero({ notes: 'Storia inventata', heritage: heritageOf(hero()), hf: { transformation: 'werewolf', wolfForm: true, feedTokens: 4, favor: 9 } })
    const active = configured(base, 1)
    const before = structuredClone(active)
    const next = changed(active, 'Gigante', 0)
    expect(next).toMatchObject({ ancestry: 'Gigante', notes: base.notes, hf: { transformation: 'shapeshifter', wolfForm: false, feedTokens: 4, favor: 9 } })
    expect(next.heritage?.community).toBe(active.heritage?.community)
    expect(next.heritage?.ancestry).toMatchObject({ mode: 'standard', ancestries: ['Gigante'], firstFrom: 'Gigante', secondFrom: 'Gigante' })
    expect(active).toEqual(before)
    expect(changeShapeshifter(active, { ancestry: 'Sconosciuta inventata', feature: 0 }, []).problem).toBeTruthy()
    expect(changeShapeshifter({ ...active, dead: true }, { ancestry: 'Gigante', feature: 0 }, []).problem).toBeTruthy()
    expect(changeShapeshifter(hero(), { ancestry: 'Gigante', feature: 0 }, []).problem).toBeTruthy()
  })

  it('offre le origini importate e mantiene identificabile quella corrente mista o personalizzata', () => {
    const imported = { kind: 'ancestry', name: 'Origine importata inventata', features: [{ name: 'Uno', text: 'a' }, { name: 'Due', text: 'b' }] } as PrintedCard
    const active = configured(hero(), 0)
    expect(shapeshifterAncestryOptions(active, [imported])).toContainEqual({ value: imported.name, label: imported.name })
    const result = changeShapeshifter(active, { ancestry: imported.name, feature: 1 }, [imported])
    expect(result.pc?.heritage?.ancestry.features[1].name).toBe('Due')
    expect(result.pc?.hf?.shapeshifter?.feature).toBe(1)
  })

  it('Pelle di Pietra non resta attiva con il privilegio inferiore della Stirpe della Terra', () => {
    const base = hero({ ancestry: 'Stirpe della Terra', stressMax: 6 })
    const upper = configured(base, 0), lower = changed(upper, currentAncestryKey(upper), 1)
    expect(pcStats(upper).armorScore - pcStats(lower).armorScore).toBe(1)
    expect(pcStats(upper).major - pcStats(lower).major).toBe(1)
    expect(pcStats(upper).severe - pcStats(lower).severe).toBe(1)
  })

  it('Aetheris sceglie Aura Benedetta oppure protezione alata, e le azioni seguono la posizione scelta', () => {
    const ally = hero({ id: 'ally' })
    const upper = configured(hero({ id: 'owner', ancestry: 'Aetheris', stressMax: 6, classState: { flying: true } }), 0)
    const lower = changed(upper, currentAncestryKey(upper), 1)
    expect(fearConversionOptions([ally, upper], ally.id).some((o) => o.choice.kind === 'blessed')).toBe(true)
    expect(fearConversionOptions([ally, lower], ally.id).some((o) => o.choice.kind === 'blessed')).toBe(false)
    expect(damageProtectionOptions([upper], upper).aetherArmor).toBe(false)
    expect(damageProtectionOptions([lower], lower).aetherArmor).toBe(true)
    const ancestry = hero({ ancestry: 'Stirpe della Marea', stressMax: 6 })
    const first = configured(ancestry, 0), second = changed(first, currentAncestryKey(first), 1)
    const powers = availableCorePowers(ancestry).filter((p) => p.ancestry)
    for (const power of powers) {
      expect(availableCorePowers(first).some((p) => p.id === power.id)).toBe(power.ancestry?.feature === 0)
      expect(availableCorePowers(second).some((p) => p.id === power.id)).toBe(power.ancestry?.feature === 1)
    }
    expect(powers.length).toBeGreaterThan(0)
  })

  it('la configurazione dei dati archiviati non cambia lo stato morto o privo di sensi', () => {
    const archived = hero({ dead: true, unconscious: true, hpMarked: 5, hope: 1, hf: { transformation: 'shapeshifter', focus: 2 } })
    const result = configureShapeshifter(archived, 0, 'legacy').pc!
    expect(result).toMatchObject({ dead: true, unconscious: true, hpMarked: 5, hope: 1, hf: { focus: 2 } })
  })

  it('rilegge in sicurezza Maschere importate errate senza modificare riserve né scelte inattive o obsolete valide', () => {
    const base = hero({ hf: { transformation: 'shapeshifter', focus: 3, favor: 8 } })
    for (const raw of [null, 0, [], { ancestry: 'Umano', feature: 2 }, { ancestry: 'Umano', feature: '0' }, { ancestry: '', feature: 0 }]) {
      const imported = sanitizePc({ ...base, hf: { ...base.hf, shapeshifter: raw } })
      if (typeof imported === 'string') throw new Error(imported)
      expect(imported.hf).toMatchObject({ transformation: 'shapeshifter', focus: 3, favor: 8 })
      expect(imported.hf?.shapeshifter).toBeUndefined()
      expect(shapeshifterMask({ ...base, hf: { ...base.hf, shapeshifter: raw } } as PC)).toBeNull()
      expect(imported.stressMax).toBe(base.stressMax)
    }
    const stale = { ancestry: 'Gigante', feature: 1 as const }
    const imported = sanitizePc({ ...base, hf: { ...base.hf, transformation: 'ghost', shapeshifter: stale } })
    if (typeof imported === 'string') throw new Error(imported)
    expect(imported.hf?.shapeshifter).toEqual(stale)
    expect(hasAncestryFeature(imported, 'Umano', 0)).toBe(true)
    expect(hasAncestryFeature({ ...imported, hf: { ...imported.hf, transformation: 'shapeshifter' } }, 'Umano', 0)).toBe(false)
  })

  it('conserva la Maschera di origini miste e personalizzate attraverso copia e schede complete, pulite o condivisibili', () => {
    const base = hero({ ancestry: 'Origine inventata' }), h = heritageOf(base)
    const features = [{ name: 'Primo inventato', text: 'Descrizione importata uno', source: 'Gigante' }, { name: 'Secondo inventato', text: 'Descrizione importata due', source: 'Umano' }] as const
    const mixed = hero({ ancestry: base.ancestry, heritage: { ...h, ancestry: { ...h.ancestry, mode: 'mixed', ancestries: ['Gigante', 'Umano'], firstFrom: 'Gigante', secondFrom: 'Umano', features: [{ ...features[0] }, { ...features[1] }] } } })
    const custom = hero({ ancestry: base.ancestry, heritage: { ...h, ancestry: { ...h.ancestry, mode: 'custom', features: [{ ...features[0] }, { ...features[1] }] } } })
    for (const original of [mixed, custom]) {
      const active = configured(original, 1)
      const copy = withFreshIds(active)
      expect(copy.id).not.toBe(active.id)
      expect(shapeshifterMask(copy)).toEqual(shapeshifterMask(active))
      for (const mode of ['complete', 'shareable'] as const) for (const clean of [false, true]) {
        const file = buildSheetFile([active], { mode, clean, includeNotes: true })
        const imported = readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0]
        expect(imported.hf?.shapeshifter).toEqual(active.hf?.shapeshifter)
        expect(shapeshifterMask(imported)).toEqual(shapeshifterMask(active))
        expect(imported.heritage?.ancestry.features[0].text).toBe(mode === 'shareable' ? '' : features[0].text)
        expect(hasAncestryFeature(imported, 'Gigante', 0)).toBe(false)
      }
    }
  })
})
