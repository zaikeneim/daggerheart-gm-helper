import { describe, expect, it } from 'vitest'
import type { CorePowerRequest } from './corePowers.ts'
import { availableCorePowers, corePower, powerUses, reconcileElementAuras } from './corePowers.ts'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { applyPcEvent, conditionsOf } from './effects.ts'
import { pcStats, weaponAttack } from './equipment.ts'
import { classAction } from './classActions.ts'
import { cleanTableState } from './pcSheet.ts'
import { safeClassState } from './classState.ts'

const hero = (classId: PC['classId'], patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'owner', name: 'Eroe inventato', classId, hope: 5, ...patch })
const ally = (): PC => hero('ranger', { id: 'ally', name: 'Alleato inventato', hpMarked: 3, stressMarked: 4 })
const run = (pcs: PC[], powerId: string, request: Partial<CorePowerRequest> = {}) => corePower(pcs, pcs[0].id, { powerId, confirmed: true, ...request }, () => 0)

describe('privilegi core con costi, bersagli e stati reali', () => {
  it('privilegio Speranza solo della classe primaria e nessun pagamento senza contesto o risorse', () => {
    const pc = hero('wizard', { multiclass: { classId: 'guardian', subclass: 'Valoroso', spellcastTrait: '' } })
    expect(availableCorePowers(pc).some((p) => p.id === 'guardian-hope')).toBe(false)
    const guard = hero('guardian', { armorMarked: 3 })
    expect(run([guard], 'guardian-hope', { confirmed: false }).pcs).toBeUndefined()
    expect(run([{ ...guard, hope: 2 }], 'guardian-hope').pcs).toBeUndefined()
    expect(run([guard], 'guardian-hope').pcs?.[0]).toMatchObject({ hope: 2, armorMarked: 1 })
  })
  it('Nessuna Tregua ha fonte e durata, non altera il valore base né si cumula con sé', () => {
    let pc = hero('warrior', { hope: 6 })
    pc = run([pc], 'warrior-hope').pcs![0]
    expect(pcStats(pc).attackBonus).toBe(1)
    expect(pc.proficiency).toBe(1)
    pc = run([pc], 'warrior-hope').pcs![0]
    expect(pcStats(pc).attackBonus).toBe(1)
    expect(pcStats(applyPcEvent(pc, 'scene')).attackBonus).toBe(1)
    expect(pcStats(applyPcEvent(pc, 'shortRest')).attackBonus).toBe(0)
  })
  it('Schivata termina a un attacco che colpisce o al riposo, non a un attacco del PG', () => {
    const pc = hero('rogue')
    const dodging = run([pc], 'rogue-hope').pcs![0]
    expect(pcStats(dodging).evasion).toBe(pcStats(pc).evasion + 2)
    expect(pcStats(applyPcEvent(dodging, 'attack')).evasion).toBe(pcStats(dodging).evasion)
    expect(pcStats(applyPcEvent(dodging, 'hit')).evasion).toBe(pcStats(pc).evasion)
    expect(pcStats(applyPcEvent(dodging, 'shortRest')).evasion).toBe(pcStats(pc).evasion)
  })
  it('Riti di Battaglia cura e assegna Speranza insieme, una volta per riposo lungo', () => {
    const pc = hero('warrior', { subclass: 'Chiamata del Coraggio', stressMarked: 3, hope: 1 })
    const result = run([pc], 'brave-rites').pcs![0]
    expect(result).toMatchObject({ stressMarked: 1, hope: 3 })
    expect(run([applyPcEvent(result, 'shortRest')], 'brave-rites').pcs).toBeUndefined()
    expect(run([applyPcEvent(result, 'longRest')], 'brave-rites').pcs).toBeDefined()
  })
  it('canzoni hanno riserve distinte, includono chi canta e crescono a due usi a Maestria', () => {
    const bard = hero('bard', { subclass: 'Trovatore', hpMarked: 2 })
    const healed = run([bard, ally()], 'song-heal', { targets: ['ally'] }).pcs!
    expect(healed.map((p) => p.hpMarked)).toEqual([1, 2])
    expect(run(healed, 'song-heal').pcs).toBeUndefined()
    expect(run(healed, 'song-hope').pcs?.[0].hope).toBe(6)
    const master = { ...healed[0], subclassStage: 'mastery' as const }
    expect(powerUses(master, availableCorePowers(master).find((p) => p.id === 'song-heal')!)).toBe(1)
    expect(run([master], 'song-heal').pcs).toBeDefined()
  })
  it('Tocco: due opzioni condividono il limite; la specializzazione concede un secondo uso', () => {
    const pc = hero('seraph', { subclass: 'Emissario Divino' })
    const healed = run([pc, ally()], 'touch-hp', { targets: ['ally'] }).pcs!
    expect(healed[1].hpMarked).toBe(1)
    expect(run(healed, 'touch-stress', { targets: ['ally'] }).pcs).toBeUndefined()
    healed[0] = { ...healed[0], subclassStage: 'specialization' }
    expect(run(healed, 'touch-stress', { targets: ['ally'] }).pcs?.[1].stressMarked).toBe(2)
    expect(run([pc], 'touch-hp', { targets: ['assente'] }).pcs).toBeUndefined()
  })
  it('Rigenerazione e Protezione: importi d4, Speranza e destinatari convalidati prima dei costi', () => {
    const pc = hero('druid', { subclass: 'Custode del Rinnovamento', subclassStage: 'specialization' })
    expect(run([pc, ally()], 'druid-regenerate', { targets: ['ally'], value: 3 }).pcs?.[1].hpMarked).toBe(0)
    expect(run([pc, ally()], 'druid-regenerate', { targets: ['ally'], value: 9 }).pcs).toBeUndefined()
    expect(run([pc, ally()], 'druid-protect', { targets: ['ally'], value: 1 }).pcs).toBeDefined()
    expect(run([pc, ally()], 'druid-protect', { targets: ['owner'], value: 1 }).pcs).toBeUndefined()
    expect(run([pc, ally()], 'druid-protect', { targets: ['ally', 'ally'], value: 2 }).pcs).toBeUndefined()
  })
  it('Illuminazione distribuisce un budget di Istinto, non la stessa cura a tutti', () => {
    const pc = hero('druid', { subclass: 'Custode del Rinnovamento', traits: { ...hero('druid').traits, instinct: 3 }, stressMarked: 2 })
    const result = run([pc, ally()], 'druid-calm', { targets: ['ally'], allocation: { owner: 1, ally: 2 } }).pcs!
    expect(result.map((p) => p.stressMarked)).toEqual([1, 2])
    expect(run([pc, ally()], 'druid-calm', { targets: ['ally'], allocation: { owner: 2, ally: 2 } }).pcs).toBeUndefined()
  })
  it('Incanalamento e aura hanno proprietario: cambiarlo o riposare elimina solo i bonus collegati', () => {
    const pc = hero('druid', { subclass: 'Custode degli Elementi', subclassStage: 'mastery', proficiency: 3 })
    let pcs = run([pc, ally()], 'channel-earth').pcs!
    expect(pcStats(pcs[0]).major).toBe(pcStats(pc).major + 3)
    pcs = run(pcs, 'element-aura', { targets: ['ally'] }).pcs!
    expect(pcStats(pcs[1]).traits.strength).toBe(ally().traits.strength + 1)
    const allyRest = reconcileElementAuras([pcs[0], applyPcEvent(pcs[1], 'shortRest')])
    expect(pcStats(allyRest[1]).traits.strength).toBe(ally().traits.strength + 1)
    const ownerRest = reconcileElementAuras([applyPcEvent(pcs[0], 'shortRest'), pcs[1]])
    expect(pcStats(ownerRest[1]).traits.strength).toBe(ally().traits.strength)
    pcs = run(pcs, 'channel-fire').pcs!
    expect(pcStats(pcs[0]).proficiency).toBe(4)
    expect(pcStats(pcs[1]).traits.strength).toBe(ally().traits.strength)
  })
  it('Svanire non è Ammantato ordinario: conserva il beneficio attaccando, termina con Paura/riposo', () => {
    const pc = hero('rogue', { subclass: 'Ombra Notturna', subclassStage: 'mastery', conditions: ['restrained', 'vulnerable'] })
    const vanished = run([pc], 'vanish').pcs![0]
    expect(conditionsOf(vanished)).toEqual(['vulnerable', 'hidden'])
    expect(applyPcEvent(vanished, 'attack').classState?.cloaked).toBe(true)
    expect(applyPcEvent(vanished, 'rollFear').classState?.cloaked).toBe(false)
    expect(applyPcEvent(vanished, 'shortRest').classState?.cloaked).toBe(false)
    expect(classAction([vanished], pc.id, { kind: 'cloak', active: false }, () => 'x').pcs?.[0].classState?.vanished).toBe(false)
  })
  it('Trascendenza: esattamente due scelte, Competenza effettiva nel danno, fine al riposo breve', () => {
    const pc = hero('sorcerer', { subclass: 'Potere Elementale', subclassStage: 'mastery', proficiency: 2 })
    expect(run([pc], 'transcend', { benefits: ['trait', 'evasion'] }).pcs).toBeUndefined()
    const changed = run([pc], 'transcend', { benefits: ['proficiency', 'trait'], trait: 'agility' }).pcs![0]
    expect(changed.proficiency).toBe(2)
    expect(pcStats(changed).proficiency).toBe(3)
    expect(pcStats(changed).traits.agility).toBe(pc.traits.agility + 1)
    const weapon = { id: 'invented', name: 'Arma inventata', category: 'primary' as const, tier: 1 as const, trait: 'Agility', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1 as const, feature: '', source: 'custom' as const }
    expect(weaponAttack(changed, weapon).damage).toBe('3d8')
    expect(pcStats(applyPcEvent(changed, 'shortRest')).proficiency).toBe(2)
    expect(run([applyPcEvent(changed, 'shortRest')], 'transcend', { benefits: ['severe', 'evasion'] }).pcs).toBeUndefined()
  })
  it('volo e Infusione hanno condizioni reali; pulizia e import non inventano attivazioni', () => {
    const pc = hero('seraph', { subclass: 'Sentinella Alata' })
    expect(run([pc], 'wings-carry').pcs).toBeUndefined()
    const flying = run([pc], 'wings').pcs![0]
    expect(run([flying], 'wings-carry').pcs?.[0].stressMarked).toBe(1)
    const sorcerer = hero('sorcerer', { subclass: 'Potere Primordiale', subclassStage: 'mastery' })
    const infused = run([sorcerer], 'infuse').pcs![0]
    expect(infused.hope).toBe(3)
    expect(applyPcEvent(infused, 'shortRest').classState?.infused).toBe(true)
    expect(applyPcEvent(infused, 'longRest').classState?.infused).toBe(false)
    expect(cleanTableState(infused).classState?.infused).toBe(false)
    expect(safeClassState({ channel: { element: 'invalid' }, flying: 'yes', infused: 'yes' })).toMatchObject({ channel: null })
  })
})
