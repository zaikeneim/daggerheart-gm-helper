import { describe, expect, it } from 'vitest'
import type { AdversaryTemplate, Armor, Combat, PC, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { cursedActionProblem, resolveWeredragonCurse, type DroppedEquipment, type WeredragonCurseRequest } from './weredragonCurses.ts'

const weapon = (id = 'weapon'): Weapon => ({ id, name: 'Arma inventata', category: 'primary', source: 'custom', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, feature: '' })
const armor = (): Armor => ({ id: 'armor', name: 'Armatura inventata', source: 'custom', tier: 1, baseMajor: 6, baseSevere: 12, baseScore: 3, feature: '' })
const pc = (id = 'p', patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `PG inventato ${id}`, hope: 4, stressMarked: 1, stressMax: 6, primaryWeapon: weapon(), secondaryWeapon: { ...weapon('secondary'), category: 'secondary' }, armor: armor(), armorMarked: 2, inventoryWeapons: [weapon('spare')], items: [{ id: 'loot', kind: 'item', name: 'Bottino inventato', text: 'Nota privata', quantity: 2 }], gold: { handfuls: 3, bags: 2, chests: 1, coins: 4 }, storedArmors: [{ armor: { ...armor(), id: 'stored' }, marked: 1 }], hf: { transformation: 'vampire', feedTokens: 4 }, ...patch })
const template = (): AdversaryTemplate => ({ id: 'gm-template', name: 'Creatura GM inventata', source: 'custom', tier: 2, type: 'Standard', difficulty: 14, major: 9, severe: 18, hp: 5, stress: 3, atk: 2, attackName: 'Attacco inventato', range: 'Melee', damage: 'd8+3', damageType: 'phy', description: '', motives: '', experiences: [], features: [{ name: 'Privilegio inventato', kind: 'Passive', text: 'Testo locale' }] })
const combat = (): Combat => ({ id: 'combat', name: 'Scontro inventato', adversaries: [], environment: null, startedAt: 1 })
const drake = (patch: Partial<Extract<WeredragonCurseRequest, { kind: 'weredrake' }>> = {}): Extract<WeredragonCurseRequest, { kind: 'weredrake' }> => ({ kind: 'weredrake', pcId: 'p', choice: 'curse', reactionFailed: true, confirmed: true, location: 'Luogo inventato', template: template(), adversaryId: 'drake', ...patch })
const petrify = (patch: Partial<Extract<WeredragonCurseRequest, { kind: 'petrify' }>> = {}): Extract<WeredragonCurseRequest, { kind: 'petrify' }> => ({ kind: 'petrify', pcId: 'p', choice: 'curse', reactionFailed: true, confirmed: true, location: 'Luogo inventato', ...patch })
const cure = (patch: Partial<Extract<WeredragonCurseRequest, { kind: 'cure' }>> = {}): Extract<WeredragonCurseRequest, { kind: 'cure' }> => ({ kind: 'cure', pcIds: ['p'], method: 'magic', confirmed: true, rangeConfirmed: true, sourceConfirmed: true, ...patch })
const recover: WeredragonCurseRequest = { kind: 'recover', pcId: 'p', confirmed: true, atLocation: true }

describe('maledizioni del Regno del Drago Mannaro', () => {
  it('previene la pietrificazione pagando esattamente tre Speranze, senza richiedere uno scontro', () => {
    const pcs = [pc(), pc('other')], before = structuredClone(pcs)
    const result = resolveWeredragonCurse(pcs, null, petrify({ choice: 'hope' }))
    expect(result.pcs?.[0]).toEqual({ ...pcs[0], hope: 1 })
    expect(result.pcs?.[1]).toBe(pcs[1]); expect(result.combat).toBeNull()
    expect(pcs).toEqual(before)
    for (const hope of [2, -1, NaN, 1.5]) expect(resolveWeredragonCurse([pc('p', { hope })], null, petrify({ choice: 'hope' })).pcs).toBeUndefined()
  })
  it('previene il Dracoide pagando tre Stress senza traboccamento in PF o bisogno del modello', () => {
    const owner = pc(), result = resolveWeredragonCurse([owner], null, drake({ choice: 'stress', template: undefined, adversaryId: undefined }))
    expect(result.pcs?.[0]).toEqual({ ...owner, stressMarked: 4 })
    for (const stressMarked of [4, 7, -1, NaN, 1.5]) expect(resolveWeredragonCurse([pc('p', { stressMarked })], null, drake({ choice: 'stress' })).pcs).toBeUndefined()
    expect(resolveWeredragonCurse([pc('p', { stressMarked: 3 })], null, drake({ choice: 'stress' })).pcs?.[0]).toMatchObject({ stressMarked: 6, hpMarked: 0 })
  })
  it('richiede conferma e reazione fallita prima di qualsiasi costo o maledizione', () => {
    const pcs = [pc()], c = combat(), before = structuredClone({ pcs, c })
    for (const request of [drake({ confirmed: false }), petrify({ location: '' }), { ...petrify({ choice: 'hope' }), reactionFailed: false }, { ...drake({ choice: 'stress' }), reactionFailed: false }]) {
      expect(resolveWeredragonCurse(pcs, c, request as WeredragonCurseRequest).pcs).toBeUndefined()
    }
    expect({ pcs, c }).toEqual(before)
  })
  it('pietrifica il PG conservando equipaggiamento, oro e gli altri stati', () => {
    const owner = pc(), result = resolveWeredragonCurse([owner], null, petrify())
    expect(result.pcs?.[0]).toEqual({ ...owner, hf: { ...owner.hf, curse: 'petrified' } })
    expect(cursedActionProblem(result.pcs![0])).toMatch(/non può agire/)
  })
  it('lascia a terra tutto ciò che è trasportato e crea una sola istanza GM collegata', () => {
    const owner = pc(), pcs = [owner, pc('other')], c = combat(), request = drake(), before = structuredClone({ pcs, c, request })
    const result = resolveWeredragonCurse(pcs, c, request), cursed = result.pcs![0], instance = result.combat!.adversaries[0]
    expect(cursed).toMatchObject({ primaryWeapon: null, secondaryWeapon: null, armor: null, armorMarked: 0, inventoryWeapons: [], items: [], gold: { handfuls: 0, bags: 0, chests: 0, coins: 0 }, hf: { curse: 'weredrake', transformation: 'vampire', feedTokens: 4 } })
    expect(cursed.curseEquipment).toMatchObject({ primaryWeapon: owner.primaryWeapon, secondaryWeapon: owner.secondaryWeapon, armor: owner.armor, armorMarked: 2, inventoryWeapons: owner.inventoryWeapons, items: owner.items, gold: owner.gold, location: 'Luogo inventato' })
    expect(cursed.storedArmors).toBe(owner.storedArmors)
    expect(cursed.curseEquipment).not.toHaveProperty('storedArmors')
    expect(instance).toMatchObject({ id: 'drake', cursedPcId: 'p', label: owner.name, template: request.template, hpMarked: 0, stressMarked: 0 })
    expect(instance.template).not.toBe(request.template); expect(cursed.curseEquipment?.primaryWeapon).not.toBe(owner.primaryWeapon)
    expect(result.pcs?.[1]).toBe(pcs[1]); expect(cursedActionProblem(cursed)).toMatch(/controllo del GM/)
    expect({ pcs, c, request }).toEqual(before)
    expect(resolveWeredragonCurse(result.pcs!, result.combat!, drake()).pcs).toBeUndefined()
  })
  it('rifiuta modelli invalidi, scontro assente e identificativi duplicati senza perdere equipaggiamento', () => {
    const pcs = [pc()], c = combat(), before = structuredClone({ pcs, c })
    for (const t of [undefined, { ...template(), hp: 0 }, { ...template(), damage: 'd0' }, { ...template(), features: null }, { ...template(), experiences: [{ name: 'x', bonus: NaN }] }]) {
      expect(resolveWeredragonCurse(pcs, c, drake({ template: t as AdversaryTemplate })).pcs).toBeUndefined()
    }
    expect(resolveWeredragonCurse(pcs, null, drake()).pcs).toBeUndefined()
    const made = resolveWeredragonCurse([pc('other')], c, drake({ pcId: 'other' }))
    expect(resolveWeredragonCurse([pc(), ...made.pcs!], made.combat!, drake()).pcs).toBeUndefined()
    expect({ pcs, c }).toEqual(before)
  })
  it('non deduce il modello Dracoide dal nome o dal livello del PG', () => {
    expect(resolveWeredragonCurse([pc()], combat(), drake({ template: undefined })).problem).toMatch(/modello GM/)
    expect(resolveWeredragonCurse([pc()], combat(), drake()).combat?.adversaries[0].template.name).toBe('Creatura GM inventata')
  })
  it.each(['sword', 'zoetrope', 'magic'] as const)('cura con %s solo dopo conferma della fonte e della portata', (method) => {
    const state = resolveWeredragonCurse([pc()], combat(), drake()), before = structuredClone(state)
    expect(resolveWeredragonCurse(state.pcs!, state.combat!, cure({ method, sourceConfirmed: false })).pcs).toBeUndefined()
    expect(resolveWeredragonCurse(state.pcs!, state.combat!, cure({ method, rangeConfirmed: false })).pcs).toBeUndefined()
    const result = resolveWeredragonCurse(state.pcs!, state.combat!, cure({ method }))
    expect(result.pcs?.[0].hf?.curse).toBeNull(); expect(result.combat?.adversaries).toEqual([])
    expect(result.pcs?.[0].curseEquipment).toEqual(state.pcs![0].curseEquipment)
    expect(result.pcs?.[0].primaryWeapon).toBeNull(); expect(cursedActionProblem(result.pcs![0])).toBeNull()
    expect(state).toEqual(before)
  })
  it('cura più creature con preflight atomico conservando altri avversari e condizioni', () => {
    const state = resolveWeredragonCurse([pc(), pc('other', { hf: { curse: 'petrified' }, conditions: ['vulnerable'] })], combat(), drake())
    const unrelated = { ...state.combat!.adversaries[0], id: 'unrelated', cursedPcId: undefined }
    const c = { ...state.combat!, adversaries: [...state.combat!.adversaries, unrelated] }, before = structuredClone({ state, c })
    expect(resolveWeredragonCurse(state.pcs!, c, cure({ pcIds: ['p', 'missing'] })).pcs).toBeUndefined()
    expect(resolveWeredragonCurse(state.pcs!, c, cure({ pcIds: ['p', 'p'] })).pcs).toBeUndefined()
    const result = resolveWeredragonCurse(state.pcs!, c, cure({ pcIds: ['p', 'other'], method: 'zoetrope' }))
    expect(result.pcs?.every((p) => p.hf?.curse === null)).toBe(true)
    expect(result.pcs?.[1].conditions).toEqual(['vulnerable']); expect(result.combat?.adversaries).toEqual([unrelated])
    expect({ state, c }).toEqual(before)
  })
  it('recupera soltanto dopo la cura e nel luogo confermato, una sola volta', () => {
    const original = pc(), state = resolveWeredragonCurse([original], combat(), drake())
    expect(resolveWeredragonCurse(state.pcs!, state.combat!, recover).pcs).toBeUndefined()
    const cured = resolveWeredragonCurse(state.pcs!, state.combat!, cure())
    expect(resolveWeredragonCurse(cured.pcs!, cured.combat!, { ...recover, atLocation: false } as unknown as WeredragonCurseRequest).pcs).toBeUndefined()
    const restored = resolveWeredragonCurse(cured.pcs!, cured.combat!, recover)
    expect(restored.pcs![0]).toEqual({ ...original, hf: { ...original.hf, curse: null } })
    expect(restored.pcs![0]).not.toHaveProperty('curseEquipment')
    expect(resolveWeredragonCurse(restored.pcs!, restored.combat!, recover).pcs).toBeUndefined()
  })
  it.each(['primaryWeapon', 'armor', 'armorMarked', 'inventoryWeapons', 'items', 'gold'] as const)('non sovrascrive %s acquisito dopo la cura', (field) => {
    const state = resolveWeredragonCurse([pc()], combat(), drake()), cured = resolveWeredragonCurse(state.pcs!, state.combat!, cure())
    const owner = { ...cured.pcs![0], [field]: pc()[field] }, before = structuredClone(owner)
    expect(resolveWeredragonCurse([owner], cured.combat!, recover).pcs).toBeUndefined()
    expect(owner).toEqual(before)
  })
  it('rifiuta snapshot importati incompleti o corrotti prima di cure e recuperi', () => {
    const state = resolveWeredragonCurse([pc()], combat(), drake()), snapshot = state.pcs![0].curseEquipment!
    for (const invalid of [null, { ...snapshot, gold: { handfuls: -1, bags: 0, chests: 0 } }, { ...snapshot, primaryWeapon: { ...weapon(), burden: '1' } }, { ...snapshot, location: '' }, { ...snapshot, items: [{ ...snapshot.items[0], quantity: NaN }] }]) {
      const owner = { ...state.pcs![0], curseEquipment: invalid as DroppedEquipment }
      expect(resolveWeredragonCurse([owner], state.combat!, cure()).pcs).toBeUndefined()
      expect(resolveWeredragonCurse([{ ...owner, hf: { curse: null } }], null, recover).pcs).toBeUndefined()
    }
  })
  it('blocca dati maledizione incoerenti, collegamenti duplicati e nuove sovrapposizioni', () => {
    expect(resolveWeredragonCurse([pc('p', { hf: { curse: 'invalid' } as unknown as PC['hf'] })], null, petrify()).pcs).toBeUndefined()
    expect(resolveWeredragonCurse([pc('p', { hf: { curse: 'petrified' } })], combat(), drake()).pcs).toBeUndefined()
    const state = resolveWeredragonCurse([pc()], combat(), drake()), duplicate = { ...state.combat!.adversaries[0], id: 'duplicate' }
    expect(resolveWeredragonCurse(state.pcs!, { ...state.combat!, adversaries: [...state.combat!.adversaries, duplicate] }, cure()).pcs).toBeUndefined()
    const cured = resolveWeredragonCurse(state.pcs!, state.combat!, cure())
    expect(resolveWeredragonCurse(cured.pcs!, cured.combat!, drake()).pcs).toBeUndefined()
    expect(resolveWeredragonCurse([pc(), pc()], null, petrify()).pcs).toBeUndefined()
  })
  it('cura una maledizione precedente senza inventare equipaggiamento lasciato o istanze mancanti', () => {
    const owner = pc('p', { hf: { curse: 'weredrake' } }), result = resolveWeredragonCurse([owner], null, cure())
    expect(result.pcs![0]).toEqual({ ...owner, hf: { curse: null } })
    expect(result.combat).toBeNull(); expect(result.pcs![0].curseEquipment).toBeUndefined()
  })
  it('rimuove il Dracoide da Accumuli, riflettori e posizioni senza lasciare riferimenti orfani', () => {
    const state = resolveWeredragonCurse([pc()], combat(), drake()), fight = state.combat!
    fight.pools = [{ id: 'pool', name: 'Inventato', value: 3, memberIds: ['drake', 'other'] }]
    fight.spotlightOwnerId = 'drake'
    fight.stage = { zones: [{ id: 'z', name: 'Zona', feature: '' }], where: { p: 'z', drake: 'z' }, engaged: [['p', 'drake']], ranges: { '["drake","p"]': 'Close' }, airborne: ['drake'] }
    const result = resolveWeredragonCurse(state.pcs!, fight, cure())
    expect(result.combat?.pools?.[0]).toMatchObject({ memberIds: ['other'], value: 3 })
    expect(result.combat?.spotlightOwnerId).toBeNull()
    expect(result.combat?.stage).toMatchObject({ where: { p: 'z' }, engaged: [], ranges: {}, airborne: [] })
  })
  it('richiede di scollegare esplicitamente un Dracoide usato come segmento, prima di qualsiasi cura', () => {
    const state = resolveWeredragonCurse([pc()], combat(), drake()), fight = state.combat!
    fight.colossi = [{ id: 'colossus', name: 'Inventato', segmentIds: ['drake', 'other'], major: 10, severe: 20, stress: 3, stressMarked: 0, brokenIds: [], fatalIds: [], cohesion: {} }]
    const before = structuredClone({ pcs: state.pcs, fight }), result = resolveWeredragonCurse(state.pcs!, fight, cure())
    expect(result.problem).toContain('Scollega')
    expect(result.pcs).toBeUndefined(); expect({ pcs: state.pcs, fight }).toEqual(before)
  })
})
