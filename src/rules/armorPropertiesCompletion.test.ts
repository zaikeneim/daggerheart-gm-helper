import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { applyPcEvent, spendPcCosts } from './effects.ts'
import { pcStats } from './equipment.ts'
import { damageProtectionOptions, planIncomingDamage, resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'

/** Armature inventate: soglie 5/10 (+1 al livello 1 = 6/11), Punteggio 4. Solo il titolo della proprietà conta. */
const hero = (feature: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'armor-pc', name: 'Eroe inventato', classId: 'wizard', subclass: '', coreRules: 'manual', level: 1, armorMarked: 0, stressMax: 6, stressMarked: 0, armor: { id: 'invented-armor', name: 'Armatura inventata', source: 'custom', tier: 1, baseMajor: 5, baseSevere: 10, baseScore: 4, feature }, ...patch })
const request = (patch: Partial<IncomingDamageRequest> = {}): IncomingDamageRequest => ({ id: 'armor-hit', pcId: 'armor-pc', amount: 20, damageType: 'phy', resistance: 'none', useArmor: true, direct: false, ...patch })

describe('Protetta', () => {
  it('toglie il Punteggio di Armatura dal solo danno magico, anche diretto, prima delle soglie', () => {
    const pc = hero('Protetta: proprietà inventata')
    // 13 magici diventano 9: Maggiore, poi la casella porta a Minore
    expect(planIncomingDamage([pc], null, request({ amount: 13, damageType: 'mag' })).plan).toMatchObject({ hp: 1, armor: 1, result: { severity: 'minor', effectiveDamage: 9 } })
    expect(planIncomingDamage([pc], null, request({ amount: 13, damageType: 'mag', direct: true })).plan).toMatchObject({ hp: 2, armor: 0, result: { effectiveDamage: 9 } })
    expect(planIncomingDamage([pc], null, request({ amount: 13, damageType: 'phy' })).plan).toMatchObject({ hp: 2, armor: 1, result: { effectiveDamage: 13 } })
    expect(planIncomingDamage([pc], null, request({ amount: 3, damageType: 'mag' })).plan).toMatchObject({ hp: 0, armor: 0, result: { severity: 'none' } })
    expect(planIncomingDamage([pc], null, request({ amount: 13, damageType: 'mag' })).plan?.notes.join(' ')).toContain('Protetta: −4')
    expect(planIncomingDamage([hero('Warded: invented property')], null, request({ amount: 13, damageType: 'mag' })).plan?.result.effectiveDamage).toBe(9)
  })
})

describe('Rinforzato', () => {
  it('alza le soglie di 2 solo con tutte le caselle segnate, a partire dal danno successivo', () => {
    const pc = hero('Rinforzato: proprietà inventata')
    expect(pcStats({ ...pc, armorMarked: 3 })).toMatchObject({ major: 6, severe: 11 })
    const full = pcStats({ ...pc, armorMarked: 4 })
    expect(full).toMatchObject({ major: 8, severe: 13 })
    expect(full.sources.map((s) => s.source).join(' ')).toContain('Rinforzato')
    expect(pcStats({ ...hero('Reinforced: invented property'), armorMarked: 4 })).toMatchObject({ major: 8, severe: 13 })
    expect(pcStats({ ...hero('Rinforzata: proprietà diversa'), armorMarked: 4 })).toMatchObject({ major: 6, severe: 11 })
    // la casella segnata in questo colpo non cambia la sua gravità
    const marking = resolveIncomingDamage([{ ...pc, armorMarked: 3 }], null, request({ amount: 7 }), () => 'effect')
    expect(marking.pcs?.[0]).toMatchObject({ hpMarked: 1, armorMarked: 4 })
    expect(pcStats(marking.pcs![0])).toMatchObject({ major: 8, severe: 13 })
    // con tutte le caselle segnate 7 danni restano Minori
    const plan = planIncomingDamage([{ ...pc, armorMarked: 4 }], null, request({ amount: 7 })).plan
    expect(plan).toMatchObject({ hp: 1, armor: 0, result: { severity: 'minor' } })
    expect(plan?.notes.join(' ')).toContain('Rinforzato')
  })
})

describe('Dolorose', () => {
  it('ogni casella costa uno Stress a chi indossa l’armatura; con lo Stress pieno la casella non si segna', () => {
    const pc = hero('Dolorose: proprietà inventata')
    const own = resolveIncomingDamage([pc], null, request(), () => 'effect')
    expect(own.pcs?.[0]).toMatchObject({ hpMarked: 2, armorMarked: 1, stressMarked: 1 })
    expect(own.note).toContain('Dolorose')
    const full = { ...pc, stressMarked: 6 }, before = structuredClone(full)
    expect(resolveIncomingDamage([full], null, request(), () => 'effect').problem).toContain('Dolorose')
    expect(full).toEqual(before)
    expect(planIncomingDamage([full], null, request({ useArmor: false })).plan).toMatchObject({ hp: 3, armor: 0 })
    expect(spendPcCosts(pc, { armor: 1, stress: 1 }, 4).pc).toMatchObject({ armorMarked: 1, stressMarked: 2 })
    expect(spendPcCosts(hero('Rinforzata: altra'), { armor: 1 }, 4).pc?.stressMarked).toBe(0)
    expect(spendPcCosts(hero('Painful: invented'), { armor: 2 }, 4).pc).toMatchObject({ armorMarked: 2, stressMarked: 2 })
  })

  it('Compagni d’Arme: casella e Stress sono del Guardiano che la segna', () => {
    const guardian = hero('Dolorose: proprietà inventata', { id: 'guardian', name: 'Guardiano inventato', classId: 'guardian', subclass: 'Valoroso', subclassStage: 'specialization' })
    const ally = hero('')
    const shared = resolveIncomingDamage([ally, guardian], null, request({ useArmor: false, protection: { allyArmorId: 'guardian', confirmed: true } }), () => 'effect')
    expect(shared.problem).toBeUndefined()
    expect(shared.pcs?.find((p) => p.id === 'guardian')).toMatchObject({ armorMarked: 1, stressMarked: 1 })
    expect(shared.pcs?.find((p) => p.id === 'armor-pc')).toMatchObject({ hpMarked: 2, stressMarked: 0 })
    expect(shared.note).toContain('Dolorose')
  })
})

describe('Impenetrabile', () => {
  const pc = hero('Impenetrabile: proprietà inventata', { hpMax: 6, hpMarked: 4 })
  const use = request({ useArmor: false, protection: { impenetrable: true, confirmed: true } })

  it('1 Stress invece dell’ultimo PF, poi non disponibile fino al riposo breve', () => {
    expect(damageProtectionOptions([pc], pc).impenetrable).toBe(true)
    const saved = resolveIncomingDamage([pc], null, use, () => 'effect')
    expect(saved.problem).toBeUndefined()
    expect(saved.pcs?.[0]).toMatchObject({ hpMarked: 5, stressMarked: 1 })
    expect(saved.note).toContain('Impenetrabile')
    expect(saved.note).not.toContain('mossa finale')
    const spent = saved.pcs![0]
    expect(damageProtectionOptions([spent], spent).impenetrable).toBe(false)
    expect(resolveIncomingDamage([spent], null, { ...use, id: 'second-hit' }, () => 'effect').problem).toContain('Impenetrabile')
    const rested = applyPcEvent(spent, 'shortRest')
    expect(damageProtectionOptions([rested], rested).impenetrable).toBe(true)
    expect(damageProtectionOptions([applyPcEvent(spent, 'longRest')], applyPcEvent(spent, 'longRest')).impenetrable).toBe(true)
  })

  it('rifiutata senza ultimo PF, con lo Stress pieno o con un’altra armatura, senza scritture', () => {
    expect(resolveIncomingDamage([{ ...pc, hpMarked: 0 }], null, use, () => 'effect').problem).toContain('ultimo PF')
    const full = { ...pc, stressMarked: 6 }, before = structuredClone(full)
    expect(resolveIncomingDamage([full], null, use, () => 'effect').problem).toContain('Impenetrabile:')
    expect(full).toEqual(before)
    const other = hero('Rinforzata: altra proprietà', { hpMarked: 4 })
    expect(damageProtectionOptions([other], other).impenetrable).toBe(false)
    expect(resolveIncomingDamage([other], null, use, () => 'effect').problem).toContain('Impenetrabile')
    expect(damageProtectionOptions([hero('Impenetrable: invented')], hero('Impenetrable: invented')).impenetrable).toBe(true)
  })
})
