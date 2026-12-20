import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { pcsFromBackup } from '../import/pcSources.ts'
import { newPc, useStore } from '../store/useStore.ts'
import type { CustomClass, PC } from '../types.ts'
import {
  allClassIds,
  classInfo,
  customClassProblems,
  customSpellcast,
  isClassId,
  mergeCustomClasses,
  newCustomClass,
  sanitizeCustomClass,
  setCustomClasses,
} from './classes.ts'
import { CLASS_IDS, CLASSES } from './constants.ts'
import { pcStats } from './equipment.ts'
import { usesHopeFear } from './hopeFear.ts'
import { buildSheetFile, readSheetFile, sanitizePc } from './pcSheet.ts'

// classe inventata per i test
const tide: CustomClass = {
  id: 'custom-maree',
  name: 'Custode delle Maree',
  origin: 'Della casa',
  domains: ['Sage', 'Grace'],
  evasion: 11,
  hp: 6,
  hopeFeature: { name: 'Risacca', text: 'Spendete 3 Speranza: un alleato Vicino si sposta.' },
  features: [{ name: 'Onda Lunga', text: 'TESTO_DEL_GM' }],
  subclasses: [
    { name: 'Corrente', spellcast: 'instinct', text: 'Base: nuotate senza tirare.' },
    { name: 'Scogliera', spellcast: '', text: '' },
  ],
  notes: 'Conchiglia, rete',
}
const sailor = (): PC => ({ ...newPc(), id: 'pc-onda', name: 'Onda', classId: tide.id, subclass: 'Corrente' })

beforeEach(() => {
  useStore.getState().resetAll()
})
afterEach(() => setCustomClasses([]))

describe('registro delle classi', () => {
  it('le classi del manuale restano quelle; quelle della casa arrivano dallo store', () => {
    expect(classInfo('warrior')).toBe(CLASSES.warrior)
    expect(classInfo(tide.id).name).toBe('Classe della casa mancante')
    useStore.getState().upsertClass(tide)
    expect(classInfo(tide.id)).toMatchObject({ name: 'Custode delle Maree', evasion: 11, hp: 6, domains: ['Sage', 'Grace'], subclasses: ['Corrente', 'Scogliera'], custom: true })
    expect(allClassIds()).toEqual([...CLASS_IDS, tide.id])
    expect(customSpellcast(tide.id, 'Corrente')).toBe('instinct')
    useStore.getState().removeClass(tide.id)
    expect(allClassIds()).toEqual(CLASS_IDS)
  })

  it('Evasione e domini del PG vengono dalla classe della casa', () => {
    useStore.getState().upsertClass(tide)
    const pc = sailor()
    // stessa armatura e stessi bonus: cambia solo l'Evasione di base
    expect(pcStats(pc).evasion - pcStats({ ...pc, classId: 'warrior' }).evasion).toBe(11 - CLASSES.warrior.evasion)
    expect(usesHopeFear(pc)).toBe(false)
  })

  it('valida identificativi, valori e classi lette da un file', () => {
    expect(isClassId('druid')).toBe(true)
    expect(isClassId('custom-x')).toBe(true)
    expect(isClassId('custom-')).toBe(false)
    expect(isClassId('paladino')).toBe(false)
    expect(customClassProblems(newCustomClass())).toEqual(expect.arrayContaining(['Manca il nome.', 'Scegli due domini.']))
    expect(customClassProblems(tide)).toEqual([])
    expect(sanitizeCustomClass({ id: 'x', name: 'a' })).toBeNull()
    const fixed = sanitizeCustomClass({ id: 'custom-y', name: 'Y', evasion: 99, subclasses: [{ name: 'S', spellcast: 'volare' }] })!
    expect(fixed).toMatchObject({ evasion: 20, hp: 6, domains: ['', ''], subclasses: [{ name: 'S', spellcast: '', text: '' }] })
    expect(mergeCustomClasses([tide], [{ ...tide, name: 'altra' }, fixed]).map((c) => c.name)).toEqual(['Custode delle Maree', 'Y'])
  })
})

describe('classi della casa nelle schede e nei backup', () => {
  it('la scheda completa porta la classe; quella condivisibile senza i testi', () => {
    useStore.getState().upsertClass(tide)
    const complete = buildSheetFile([sailor()], { mode: 'complete', clean: true, includeNotes: true })
    expect(complete.classes).toEqual([tide])
    const shared = buildSheetFile([sailor()], { mode: 'shareable', clean: true, includeNotes: true })
    expect(JSON.stringify(shared)).not.toContain('TESTO_DEL_GM')
    expect(shared.classes![0]).toMatchObject({ name: 'Custode delle Maree', hopeFeature: { name: 'Risacca', text: '' }, subclasses: [{ name: 'Corrente', spellcast: 'instinct', text: '' }, { name: 'Scogliera' }] })
    // un guerriero non porta classi
    expect(buildSheetFile([{ ...sailor(), classId: 'warrior' }], { mode: 'complete', clean: true, includeNotes: true }).classes).toBeUndefined()

    const read = readSheetFile(JSON.parse(JSON.stringify(complete)))
    expect(read.pcs[0].classId).toBe(tide.id)
    expect(read.classes).toEqual([tide])
    expect(sanitizePc({ name: 'X', classId: 'paladino' })).toBe('classe sconosciuta (paladino)')
  })

  it('il ripristino di un backup tiene le classi locali e aggiunge quelle del backup', () => {
    const local: CustomClass = { ...tide, id: 'custom-locale', name: 'Locale' }
    useStore.getState().upsertClass(local)
    useStore.getState().upsertClass(tide)
    const backup = useStore.getState().exportBackup()
    expect(pcsFromBackup({ ...backup, pcs: [sailor()] }).classes).toEqual([local, tide])
    useStore.getState().resetAll()
    const other: CustomClass = { ...tide, id: 'custom-altra', name: 'Altra' }
    useStore.getState().upsertClass(other)
    useStore.getState().importBackup(backup)
    expect(useStore.getState().customClasses.map((c) => c.name)).toEqual(['Altra', 'Locale', 'Custode delle Maree'])
    expect(classInfo(other.id).name).toBe('Altra')
  })
})
