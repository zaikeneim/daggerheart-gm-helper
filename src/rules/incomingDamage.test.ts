import { describe, expect, it, vi } from 'vitest'
import type { Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { newCompanion } from './companion.ts'
import { applyPcEvent, withEffects } from './effects.ts'
import { pcStats } from './equipment.ts'
import { classUses } from './classActions.ts'
import { LOYAL_FRIEND, planIncomingDamage, protectCompanion, resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Eroe inventato', classId: 'warrior', subclass: '', coreRules: 'manual', armor: { id: 'armor', name: 'Armatura inventata', tier: 1, source: 'custom', baseMajor: 4, baseSevere: 9, baseScore: 3, feature: '' }, ...patch })
const guardian = (patch: Partial<PC> = {}) => hero({ id: 'g', name: 'Guardiano inventato', classId: 'guardian', subclass: 'Valoroso', subclassStage: 'mastery', ...patch })
const druid = (element: 'earth' | 'air' | 'fire' | 'water', patch: Partial<PC> = {}) => hero({ classId: 'druid', subclass: 'Custode degli Elementi', subclassStage: 'mastery', classState: { channel: { element, aura: true, allies: [] } }, ...patch })
const request = (patch: Partial<IncomingDamageRequest> = {}): IncomingDamageRequest => ({ id: 'damage', pcId: 'p', amount: 10, damageType: 'phy', resistance: 'none', useArmor: false, direct: false, attackHit: true, ...patch })
const combat = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Avversario inventato', template: { ...blankAdversary(), id: 't', hp: 5, stress: 3, major: 5, severe: 10 }, hpMarked: 0, stressMarked: 0, tokens: 0, acted: true, defeated: false, conditions: [], notes: '' }], stage: { zones: [{ id: 'z', name: 'Zona inventata', feature: '' }, { id: 'b', name: 'Seconda inventata', feature: '' }], where: { p: 'z', a: 'z' }, engaged: [['p', 'a']], ranges: {}, airborne: [] } })
const go = (pcs: PC[], req = request(), fight: Combat | null = null) => resolveIncomingDamage(pcs, fight, req, () => 'last')

describe('protezioni del danno: nessun pagamento parziale', () => {
  it('Volontà di Ferro richiede due caselle, solo fisico e non diretto', () => {
    const p = guardian({ id: 'p' }), req = request({ useArmor: true, protection: { iron: true, confirmed: true } })
    const result = go([p], req)
    expect(result.problem).toBeUndefined(); expect(result.pcs![0]).toMatchObject({ hpMarked: 1, armorMarked: 2 })
    expect(go([p], { ...req, damageType: 'mag' }).pcs).toBeUndefined()
    expect(go([p], { ...req, direct: true }).pcs).toBeUndefined()
    expect(go([{ ...p, armorMarked: 2 }], req).pcs).toBeUndefined()
    expect(p.armorMarked).toBe(0)
  })
  it('costi composti della stessa fonte: Compagni d’Arme e Salvezza non possono pagarsi a metà', () => {
    const ally = hero(), source = guardian({ multiclass: { classId: 'seraph', subclass: 'Emissario Divino', spellcastTrait: 'strength' }, hope: 3, armorMarked: 3 })
    const req = request({ protection: { allyArmorId: 'g', confirmed: true } })
    const rng = vi.fn()
    expect(resolveIncomingDamage([ally, source], null, req, () => 'id', rng).pcs).toBeUndefined()
    expect(source.hope).toBe(3); expect(ally.hpMarked).toBe(0); expect(rng).not.toHaveBeenCalled()
  })
  it('Compagni d’Arme paga l’armatura del Guardiano e non quella dell’alleato', () => {
    const result = go([hero(), guardian()], request({ protection: { allyArmorId: 'g', confirmed: true } }))
    expect(result.pcs![0]).toMatchObject({ hpMarked: 2, armorMarked: 0 })
    expect(result.pcs![1]).toMatchObject({ hpMarked: 0, armorMarked: 1 })
  })
  it('Protettore Fedele cambia destinatario prima di soglie, armatura e trasformazioni', () => {
    const ally = hero({ hpMarked: 4 }), g = guardian({ armor: { ...hero().armor!, baseMajor: 9, baseSevere: 19 } })
    const result = go([ally, g], request({ protection: { redirectId: 'g', confirmed: true }, useArmor: true }))
    expect(result.pcs![0].hpMarked).toBe(4)
    expect(result.pcs![1]).toMatchObject({ hpMarked: 1, armorMarked: 1, stressMarked: 1 })
    expect(go([hero({ hpMarked: 3 }), g], request({ protection: { redirectId: 'g', confirmed: true } })).pcs).toBeUndefined()
  })
  it('Salvezza del Consacrato costa 3 Speranze al proprietario, non al destinatario', () => {
    const s = hero({ id: 's', classId: 'seraph', hope: 3 })
    const result = go([hero(), s], request({ protection: { seraphId: 's', confirmed: true } }))
    expect(result.pcs![0].hpMarked).toBe(2); expect(result.pcs![1].hope).toBe(0)
    expect(go([hero(), { ...s, hope: 2 }], request({ protection: { seraphId: 's', confirmed: true } })).pcs).toBeUndefined()
  })
  it('Difensore richiede maestria, Forma Bestiale e almeno due PF dopo l’armatura', () => {
    const form: NonNullable<PC['beastform']> = { name: 'Bestia inventata', formIds: [], tier: 1, kind: 'standard', traitBonuses: {}, evasion: 0, attack: null, damageBonus: 0, thresholds: 0, advantages: [], features: [], fragile: false, since: 0 }
    const d = druid('water', { id: 'd', subclass: 'Custode del Rinnovamento', beastform: form })
    const req = request({ protection: { renewalId: 'd', confirmed: true } })
    const result = go([hero(), d], req)
    expect(result.pcs![0].hpMarked).toBe(2); expect(result.pcs![1].stressMarked).toBe(1)
    expect(go([hero(), { ...d, beastform: null }], req).pcs).toBeUndefined()
    expect(go([hero(), d], { ...req, amount: 5, useArmor: true }).pcs).toBeUndefined()
  })
  it('Aura di Aria riduce i danni prima delle soglie, soltanto da attacco non in Mischia', () => {
    const source = druid('air', { id: 'd' }), req = request({ amount: 12, protection: { airId: 'd', airValue: 8, confirmed: true } })
    expect(go([hero(), source], req).pcs![0].hpMarked).toBe(1)
    expect(go([hero(), source], { ...req, melee: true }).pcs).toBeUndefined()
    expect(go([hero(), source], { ...req, attackHit: false }).pcs).toBeUndefined()
  })
  it('Terra usa un d6 per ciascun PF finale, non un numero arbitrario', () => {
    const p = druid('earth'), req = request({ amount: pcStats(p).severe, protection: { earth: true, earthValues: [6, 1, 6], confirmed: true } })
    expect(go([p], req).pcs![0].hpMarked).toBe(1)
    expect(go([p], { ...req, protection: { ...req.protection, earthValues: [6] } }).pcs).toBeUndefined()
    expect(go([p], { ...req, protection: { ...req.protection, earthValues: [] } }).pcs).toBeUndefined()
    expect(planIncomingDamage([p], null, { ...req, protection: { ...req.protection, earthValues: [] } }).plan?.hpBeforeEarth).toBe(3)
  })
  it('Fuoco risponde a danni effettivi anche senza PF, ma non a immunità o distanza non in Mischia', () => {
    const p = druid('fire'), req = request({ amount: 1, useArmor: true, melee: true, enemyId: 'a', protection: { fire: true, fireValue: 10, confirmed: true } })
    const result = go([p], req, combat())
    expect(result.pcs![0].hpMarked).toBe(0); expect(result.combat!.adversaries[0].hpMarked).toBe(3)
    expect(go([p], { ...req, resistance: 'immune' }, combat()).pcs).toBeUndefined()
    expect(go([p], { ...req, melee: false }, combat()).pcs).toBeUndefined()
  })
  it('Acqua sposta dopo aver subito danni, paga Stress e rompe gli ingaggi della vecchia zona', () => {
    const p = druid('water'), req = request({ amount: 1, useArmor: true, enemyId: 'a', protection: { waterZone: 'b', confirmed: true } })
    const result = go([p], req, combat())
    expect(result.pcs![0]).toMatchObject({ stressMarked: 1, hpMarked: 0 })
    expect(result.combat!.stage).toMatchObject({ where: { a: 'b' }, engaged: [] })
    expect(go([p], { ...req, protection: { waterZone: 'missing', confirmed: true } }, combat()).pcs).toBeUndefined()
  })
  it('Preghiera e tutte le protezioni convalidate prima della scrittura o di un dado Furia', () => {
    const s = hero({ id: 's', classId: 'seraph', hope: 2, classState: { prayerDice: [{ id: 'die', value: 4 }] } })
    const req = request({ prayer: { ownerId: 's', dieIds: ['die'] }, protection: { seraphId: 's', confirmed: true } })
    expect(go([hero(), s], req).pcs).toBeUndefined(); expect(s.classState?.prayerDice).toHaveLength(1)
    const success = go([hero(), { ...s, hope: 3 }], req)
    expect(success.pcs![1]).toMatchObject({ hope: 0, classState: { prayerDice: [] } }); expect(success.pcs![0].hpMarked).toBe(1)
  })
  it('un danno magico assorbito con armatura dà Infusione, e l’ultimo PF chiude Forma e prepara Legame', () => {
    const sorc = hero({ classId: 'sorcerer', subclass: 'Potere Primordiale', subclassStage: 'mastery' })
    expect(go([sorc], request({ amount: 1, useArmor: true, damageType: 'mag' })).pcs![0].classState?.infused).toBe(true)
    const ranger = hero({ classId: 'ranger', subclass: 'Ferale', hpMarked: 5, companion: { ...newCompanion(), upgrades: ['bonded'] } })
    const result = go([ranger], request({ amount: 1 }))
    expect(result.pcs![0].classState?.companionBond).toEqual({ id: 'last', used: false })
  })
  it('Schivata termina solo sul destinatario realmente colpito, anche se l’armatura evita tutti i PF', () => {
    const p = withEffects(hero(), [{ id: 'dodge', name: 'Inventato', source: 'Inventata', conditions: [], expires: 'hit', modifiers: { evasion: 2 } }])
    expect(go([p], request({ amount: 1, useArmor: true })).pcs![0].effects).toEqual([])
    expect(go([p], request({ amount: 1, useArmor: true, attackHit: false })).pcs![0].effects).toHaveLength(1)
  })
  it('il trasferimento del danno non cambia chi è stato colpito dal tiro attacco', () => {
    const dodge = { id: 'dodge', name: 'Inventato', source: 'Inventata', conditions: [], expires: 'hit' as const, modifiers: { evasion: 2 } }
    const p = withEffects(hero({ hpMarked: 4 }), [dodge]), g = withEffects(guardian(), [dodge])
    const result = go([p, g], request({ protection: { redirectId: 'g', confirmed: true } }))
    expect(result.pcs![0].effects).toEqual([])
    expect(result.pcs![1].effects).toHaveLength(1)
  })
  it('conferma ripetuta rifiutata senza alterare ancora costi e PF', () => {
    const first = go([hero()], request(), combat())
    expect(resolveIncomingDamage(first.pcs!, first.combat!, request(), () => 'id').pcs).toBeUndefined()
  })
  it('l’ingresso in Lupo non spende Stress se non si subiscono PF, e l’ultimo Stress causa subito Furia', () => {
    const p = hero({ hf: { transformation: 'werewolf', wolfForm: false } })
    expect(go([p], request({ amount: 1, useArmor: true, wolf: true })).pcs).toBeUndefined()
    const full = { ...p, stressMarked: p.stressMax - 1 }
    const result = go([full], request({ amount: 1, wolf: true }))
    expect(result.pcs![0].hf?.wolfForm).toBe(false)
    expect(result.note).toContain('Furia Ululante')
  })
})

describe('Amico Fedele nelle due direzioni', () => {
  const ranger = () => hero({ classId: 'ranger', subclass: 'Ferale', subclassStage: 'mastery', hpMarked: 5, companion: { ...newCompanion(), stressMarked: 2 } })
  it('il compagno prende il colpo dell’ultimo PF e non si consumano armature del PG', () => {
    const p = ranger(), req = request({ amount: 10, useArmor: true, protection: { loyal: true, confirmed: true } })
    const result = go([p], req)
    expect(result.pcs![0]).toMatchObject({ hpMarked: 5, armorMarked: 0, companion: { stressMarked: 3, away: true } })
    expect(classUses(result.pcs![0], LOYAL_FRIEND)).toBe(0)
    expect(classUses(applyPcEvent(result.pcs![0], 'shortRest'), LOYAL_FRIEND)).toBe(0)
    expect(classUses(applyPcEvent(result.pcs![0], 'longRest'), LOYAL_FRIEND)).toBe(1)
  })
  it('Corazzato è una scelta distinta, Amico Fedele non libera risorse gratis', () => {
    const p = ranger(), req = request({ protection: { loyal: true, companionArmor: true, confirmed: true } })
    expect(go([p], req).pcs).toBeUndefined()
    const result = go([{ ...p, companion: { ...p.companion!, upgrades: ['armored'] } }], req)
    expect(result.pcs![0]).toMatchObject({ armorMarked: 1, hpMarked: 5, companion: { stressMarked: 2, away: false } })
  })
  it('il Ranger prende l’ultimo Stress solo con conferma, disponibilità e un uso per lungo', () => {
    const p = ranger(), result = protectCompanion(p, true)
    expect(result.pc).toMatchObject({ stressMarked: 1, companion: { stressMarked: 2, away: false } })
    expect(protectCompanion(result.pc!, true).pc).toBeUndefined()
    expect(protectCompanion(p, false).pc).toBeUndefined()
    expect(protectCompanion({ ...p, stressMarked: p.stressMax }, true).pc).toBeUndefined()
  })
  it('un attacco preso dal compagno non termina la Forma Bestiale fragile del PG', () => {
    const p = { ...ranger(), beastform: { name: 'Forma inventata', formIds: [], tier: 1 as const, kind: 'standard' as const, traitBonuses: {}, evasion: 0, attack: null, damageBonus: 0, thresholds: 0, advantages: [], features: [], fragile: true, since: 0 } }
    expect(go([p], request({ protection: { loyal: true, confirmed: true } })).pcs![0].beastform).not.toBeNull()
  })
})
