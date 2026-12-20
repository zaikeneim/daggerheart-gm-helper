import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { CLASSES, ANCESTRIES, COMMUNITIES } from './constants.ts'
import { subclassOf, subclassSpellcast } from './classAccess.ts'
import { ancestryName, communityName, subclassName } from '../import/printedCards.ts'
import { hasAncestryFeature, heritageOf, subclassCards } from './heritage.ts'
import { pcStats } from './equipment.ts'
import { brawlerStrike, isMartialArtist, markedForDeathDie, restExpansion, spellcastTraitOf, usesHopeFear } from './hopeFear.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
const hero = (patch: Partial<PC>): PC => ({ ...newPc(), ...patch })

describe('identità ufficiali italiane e compatibilità HF', () => {
  it('propone i nomi ufficiali senza aggiungere classi inesistenti', () => {
    expect(CLASSES.assassin.subclasses).toContain('Gilda dei Carnefici')
    expect(CLASSES.brawler.subclasses).toContain('Juggernaut')
    expect(CLASSES.witch.subclasses).toEqual(['Strega Liminale', 'Strega Lunare'])
    expect(CLASSES.warlock.subclasses).toContain("Patto dell'Infinito")
    expect(ANCESTRIES).toContain('Stirpe della Terra')
    expect(COMMUNITIES).toEqual(expect.arrayContaining(['Affrancata', 'Artica', 'Rustica', 'Esule', 'Marziale']))
  })
  it('legge sottoclassi ufficiali, precedenti traduzioni e nomi inglesi come la stessa identità', () => {
    for (const subclass of ['Colosso', 'Juggernaut']) expect(subclassOf(hero({ classId: 'brawler', subclass }), 'brawler')).toBe('Juggernaut')
    for (const subclass of ['Siepe', 'Hedge', 'Strega Liminale']) expect(spellcastTraitOf(hero({ classId: 'witch', subclass, spellcastTrait: '' }))).toBe('knowledge')
    expect(subclassSpellcast('assassin', 'Gilda dei Carnefici')).toBe('agility')
    expect(subclassSpellcast('warlock', "Patto dell'Infinito")).toBe('presence')
    expect(subclassName('PATTO DELL’INFINITO')).toBe("Patto dell'Infinito")
    expect(ancestryName('STIRPE DELLA TERRA')).toBe('Stirpe della Terra')
    expect(communityName('ARTICA')).toBe('Artica')
  })
  it('lega le carte ufficiali anche a PG ancora salvati coi nomi precedenti', () => {
    const card = { code: 13, kind: 'subclass' as const, name: "Patto dell'Infinito", title: 'PATTO DELL’INFINITO', stage: 'foundation' as const, features: [], description: '', text: '', page: 1, rect: { x: 0, y: 0, w: 1, h: 1 } }
    expect(subclassCards([card], "Patto dell'Eterno")).toHaveLength(1)
  })
  it('Pelle di Pietra mantiene la posizione del privilegio nelle origini miste', () => {
    const old = hero({ ancestry: 'Stirpe Terrena' }), official = hero({ ancestry: 'Stirpe della Terra' })
    expect(pcStats(old)).toEqual(pcStats(official))
    expect(hasAncestryFeature(official, 'Stirpe Terrena', 0)).toBe(true)
    const h = heritageOf(official)
    const mixed = { ...official, heritage: { ...h, ancestry: { ...h.ancestry, mode: 'mixed' as const, ancestries: ['Stirpe della Terra', 'Umano'], firstFrom: 'Umano', secondFrom: 'Stirpe della Terra' } } }
    expect(hasAncestryFeature(mixed, 'Stirpe Terrena', 0)).toBe(false)
  })
  it('Artica e la precedente Glaciale curano un PF anche senza stato HF', () => {
    for (const community of ['Glaciale', 'Artica']) expect(restExpansion(hero({ community, hpMarked: 2 }), 'short', []).hpMarked).toBe(1)
  })
  it('Maestria del Carnefice usa d8, non basta il livello; la multiclasse resta Base', () => {
    const pc = hero({ classId: 'assassin', subclass: 'Gilda dei Carnefici', level: 8 })
    expect(markedForDeathDie(pc)).toBe(6)
    expect(markedForDeathDie({ ...pc, subclassStage: 'mastery' })).toBe(8)
    expect(markedForDeathDie({ ...pc, classId: 'wizard', multiclass: { classId: 'assassin', subclass: 'Gilda dei Giustizieri', spellcastTrait: 'agility' }, subclassStage: 'mastery' })).toBe(6)
  })
  it('la multiclasse Lottatore ha Colpo e strumenti, senza ottenere una Maestria', () => {
    const pc = hero({ classId: 'wizard', subclass: 'Scuola della Guerra', primaryWeapon: null, secondaryWeapon: null, multiclass: { classId: 'brawler', subclass: 'Artista Marziale', spellcastTrait: 'knowledge' } })
    expect(usesHopeFear(pc)).toBe(true)
    expect(brawlerStrike(pc)).not.toBeNull()
    expect(isMartialArtist(pc)).toBe(true)
  })
  it('il Mantello del Warlock secondario mantiene il bonus del rango', () => {
    const pc = hero({ classId: 'wizard', multiclass: { classId: 'warlock', subclass: "Patto dell'Infinito", spellcastTrait: 'presence' }, level: 5, hf: { mantle: true } })
    expect(pcStats(pc).severe - pcStats({ ...pc, hf: {} }).severe).toBe(3)
    const wrath = { ...pc, multiclass: { ...pc.multiclass!, subclass: "Patto dell'Ira" } }
    expect(pcStats(wrath).severe).toBe(pcStats({ ...wrath, hf: {} }).severe)
  })
  it('i modelli italiani accedono agli stessi strumenti dei corrispondenti inglesi', () => {
    expect(presetFor('imp~hope-fear~frame-il-regno-del-drago-mannaro')).toBe(FRAME_PRESETS['reign-of-the-weredragon'])
    expect(presetFor('imp~hope-fear~frame-il-cuore-oscuro-di-andaluria')).toBe(FRAME_PRESETS['dark-heart-of-andaluria'])
    expect(presetFor('imp~hope-fear~frame-il-cammino-verso-l-orizzonte')).toBe(FRAME_PRESETS['journey-to-horizon'])
  })
  it('i bonus delle fasi richiedono la Maestria e comprendono anche il danno crescente', () => {
    const pc = hero({ classId: 'witch', subclass: 'Strega Lunare', hf: { lunarPhase: 4 } })
    const none = pcStats({ ...pc, hf: {} })
    expect(pcStats(pc).severe).toBe(none.severe)
    expect(pcStats({ ...pc, subclassStage: 'mastery' }).severe).toBe(none.severe + 3)
    expect(pcStats({ ...pc, subclassStage: 'mastery', hf: { lunarPhase: 2 } }).damageBonus).toBe(none.damageBonus + 2)
    expect(pcStats({ ...pc, subclassStage: 'mastery', hf: { lunarPhase: 6 } }).evasion).toBe(none.evasion + 1)
  })
})
