import { describe, expect, it, vi } from 'vitest'
import type { Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { applyPcEvent } from './effects.ts'
import { restExpansion } from './hopeFear.ts'
import { hfPoolValue } from './hopeFearPools.ts'
import { hfUseAvailable } from './hopeFearCosts.ts'
import { createOrAssignTalisman } from './hopeFearTalisman.ts'
import { planIncomingDamage, resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'
import { withFreshIds } from './pcSheet.ts'
const witch = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'w', name: 'Ada inventata', classId: 'witch', subclass: 'Strega Liminale', hope: 4, ...patch })
const bearer = (): PC => ({ ...newPc(), id: 'b', name: 'Viandante inventato', classId: 'warrior', coreRules: 'manual', armor: { id: 'a', name: 'Originale', source: 'custom', tier: 1, baseMajor: 4, baseSevere: 9, baseScore: 3, feature: '' } })
const request = (patch: Partial<IncomingDamageRequest> = {}): IncomingDamageRequest => ({ id: 'hit', pcId: 'b', amount: 10, damageType: 'phy', resistance: 'none', direct: false, useArmor: false, protection: { confirmed: true, talismanIds: ['w'] }, ...patch })
const create = (pcs = [witch(), bearer()], hope = 3) => createOrAssignTalisman(pcs, 'w', { mode: 'create', bearerId: 'b', hope, confirmed: true })
const fight = (): Combat => ({ id: 'c', name: 'Inventato', startedAt: 0, environment: null, adversaries: [] })
describe('Talismano Incantato: portatore, costo, durata e danno effettivo', () => {
  it('paga N Speranze, crea N gettoni per il portatore e non permette un secondo uso prima del riposo', () => {
    const pcs = [witch(), bearer()], r = create(pcs)
    expect(r.pcs?.[0]).toMatchObject({ hope: 1, hf: { talismanTokens: 3, talismanBearerId: 'b' } })
    expect(r.pcs?.[1]).toBe(pcs[1]); expect(pcs[0].hope).toBe(4)
    expect(hfUseAvailable(r.pcs![0], 'talisman')).toBe(false)
    expect(create(r.pcs!).pcs).toBeUndefined()
    for (const hope of [0, -1, 5, 1.5]) expect(create(pcs, hope).pcs).toBeUndefined()
    expect(createOrAssignTalisman(pcs, 'w', { mode: 'create', bearerId: 'b', hope: 2, confirmed: false }).pcs).toBeUndefined()
  })
  it('fonte, portatore ed azione verificati; la multiclasse fornisce la Base ma non inventa risorse', () => {
    for (const patch of [{ subclass: 'Strega Lunare' }, { dead: true }, { unconscious: true }, { hpMarked: 6 }]) expect(create([witch(patch), bearer()]).pcs).toBeUndefined()
    expect(createOrAssignTalisman([witch()], 'w', { mode: 'create', bearerId: 'missing', hope: 1, confirmed: true }).pcs).toBeUndefined()
    const pc = witch({ classId: 'assassin', subclass: 'Gilda degli Avvelenatori', multiclass: { classId: 'witch', subclass: 'Siepe', spellcastTrait: 'knowledge' }, hf: { subclassTokens: 4 } })
    const r = create([pc, bearer()], 2)
    expect(hfPoolValue(r.pcs![0], 'toxins')).toBe(4); expect(hfPoolValue(r.pcs![0], 'talisman')).toBe(2)
  })
  it('la consegna di un oggetto già risolto non ricrea gettoni o addebita altra Speranza', () => {
    const pcs = create().pcs!, owner = pcs[0]
    const r = createOrAssignTalisman(pcs, 'w', { mode: 'assign', bearerId: 'w', confirmed: true })
    expect(r.pcs?.[0]).toMatchObject({ hope: owner.hope, hf: { talismanTokens: 3, talismanBearerId: 'w' } })
    expect(r.note).toContain('consegna'); expect(hfUseAvailable(r.pcs![0], 'talisman')).toBe(false)
    expect(createOrAssignTalisman([witch(), bearer()], 'w', { mode: 'assign', bearerId: 'b', confirmed: true }).pcs).toBeUndefined()
  })
  it('anteprima pura, poi un gettone evita un PF senza abbassare la gravità del danno', () => {
    const pcs = create().pcs!, q = request(), preview = planIncomingDamage(pcs, fight(), q)
    expect(preview.plan?.hp).toBe(2); expect(preview.plan?.result.severity).toBe('severe')
    expect(hfPoolValue(pcs[0], 'talisman')).toBe(3)
    const r = resolveIncomingDamage(pcs, fight(), q, () => 'last')
    expect(r.pcs?.[1].hpMarked).toBe(2); expect(hfPoolValue(r.pcs![0], 'talisman')).toBe(2)
    expect(r.note).not.toContain('gettone'); expect(r.note).not.toContain('Ada inventata')
    expect(resolveIncomingDamage(r.pcs!, r.combat!, q, () => 'last').pcs).toBeUndefined()
  })
  it('nessuna spesa per portatore errato, duplicati o PF già evitati da altre difese', () => {
    const pcs = create().pcs!, rng = vi.fn(() => 0)
    for (const q of [request({ pcId: 'w' }), request({ amount: 0 }), request({ protection: { confirmed: true, talismanIds: ['w', 'w'] } }), request({ protection: { confirmed: false, talismanIds: ['w'] } })]) expect(resolveIncomingDamage(pcs, fight(), q, () => 'last', rng).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled(); expect(hfPoolValue(pcs[0], 'talisman')).toBe(3)
  })
  it('due fonti distinte possono contribuire una volta ciascuna, senza sprecare gettoni oltre i PF residui', () => {
    const pcs = create().pcs!, other = { ...pcs[0], id: 'other', name: 'Altra Strega inventata' }
    const q = request({ protection: { confirmed: true, talismanIds: ['w', 'other'] } })
    const r = resolveIncomingDamage([...pcs, other], fight(), q, () => 'last')
    expect(r.hp).toBe(1); expect(hfPoolValue(r.pcs![0], 'talisman')).toBe(2); expect(hfPoolValue(r.pcs![2], 'talisman')).toBe(2)
    expect(planIncomingDamage([...pcs, other], null, { ...q, amount: 1 }).plan).toBeUndefined()
  })
  it('il giocatore può risolvere il talismano prima dei dadi di Terra, senza pagarlo due volte', () => {
    const pcs = create().pcs!
    pcs[1] = { ...pcs[1], classId: 'druid', level: 8, subclass: 'Custode degli Elementi', subclassStage: 'mastery', classState: { channel: { element: 'earth', aura: false, allies: [] } } }
    const q = request({ amount: 100, protection: { confirmed: true, earth: true, earthValues: [6, 6], talismanIds: ['w'], talismanBeforeEarth: true } })
    const preview = planIncomingDamage(pcs, fight(), q)
    expect(preview.plan?.hpBeforeEarth).toBe(2); expect(preview.plan?.hp).toBe(0)
    const r = resolveIncomingDamage(pcs, fight(), q, () => 'last')
    expect(r.hp).toBe(0); expect(hfPoolValue(r.pcs![0], 'talisman')).toBe(2)
    expect(planIncomingDamage(pcs, fight(), { ...q, protection: { ...q.protection, talismanBeforeEarth: false, earthValues: [6, 6, 6] } }).plan).toBeUndefined()
  })
  it('riposo del portatore non cancella il talismano; quello del proprietario cancella gettoni e collegamento', () => {
    const pcs = create().pcs!
    expect(hfPoolValue(pcs[0], 'talisman')).toBe(3)
    restExpansion(pcs[1], 'short', [])
    const rested = restExpansion(applyPcEvent(pcs[0], 'shortRest'), 'short', [])
    expect(rested.hf?.talismanBearerId).toBeNull(); expect(hfPoolValue(rested, 'talisman')).toBe(0)
    expect(hfUseAvailable(rested, 'talisman')).toBe(true)
    const respec = restExpansion({ ...pcs[0], subclass: 'Strega Lunare' }, 'short', [])
    expect(respec.hf?.talismanTokens).toBe(0); expect(respec.hf?.talismanBearerId).toBeNull()
  })
  it('la copia di un PG rimappa il portatore se stesso e non si collega a un PG esterno per ID', () => {
    const own = witch({ hf: { talismanTokens: 3, talismanBearerId: 'w' } }), copied = withFreshIds(own)
    expect(copied.hf?.talismanBearerId).toBe(copied.id)
    const foreign = withFreshIds({ ...own, hf: { ...own.hf, talismanBearerId: 'external' } })
    expect(foreign.hf).toMatchObject({ talismanTokens: 3, talismanBearerId: null })
    expect(own.hf?.talismanBearerId).toBe('w')
  })
})
