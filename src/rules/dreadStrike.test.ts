import { expect, it } from 'vitest'
import type { Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { dreadStrikeApplied, dreadStrikeUsed, resolveDreadStrike, type DreadStrikeContext, type DreadStrikeRequest } from './dreadStrike.ts'
import { applyPcEvent } from './effects.ts'
import { moveDomainCard } from './domainCardMoves.ts'
import { buildSheetFile, readSheetFile } from './pcSheet.ts'

const owner = (): PC => ({ ...newPc(), id: 'p', hope: 4, domainCards: [{ id: 'o', card: { id: 'import-invented', name: 'Colpo Crudele', source: 'import', domain: 'Dread', type: 'Spell', level: 5, recallCost: 2, text: 'GM_ONLY inventato' }, inLoadout: true, mechanic: 'dread-cruel-strike', exhausted: false, tokens: 0 }], effects: [{ id: 'other', name: 'Effetto inventato', source: 'GM', expires: 'manual', conditions: ['hidden'] }] })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: ['a', 'b'].map((id) => ({ id, label: `Creatura inventata ${id}`, template: { ...blankAdversary(), hp: 5 }, hpMarked: 1, stressMarked: 0, defeated: false, acted: false, tokens: 0, conditions: [], notes: 'GM_ONLY segreto' })) })
const context: DreadStrikeContext = { id: 'attack', actorId: 'p', combatId: 'c', damage: 10, roll: { success: true, crit: false } }
const request: DreadStrikeRequest = { targetId: 'a', confirmed: true, dealtHp: true }
const run = (p = owner(), fear = 4, ctx = context, req = request, combat = fight()) => resolveDreadStrike([p], [p], combat, fear, ctx, req)

it('Speranza e Paura cambiano insieme, senza modificare il bersaglio o ripetere danni', () => {
  const p = owner(), absent = { ...newPc(), id: 'out', hope: 6 }, combat = fight(), before = structuredClone(combat)
  const out = resolveDreadStrike([p, absent], [p], combat, 4, context, request)
  expect(out.fear).toBe(3); expect(out.pcs?.[0]).toMatchObject({ hope: 3, stressMarked: 0, hpMarked: 0 })
  expect(out.pcs?.[1]).toBe(absent); expect(combat).toEqual(before); expect(p.hope).toBe(4)
  expect(out.pcs?.[0].effects).toContainEqual(p.effects![0])
})
it('non basta tirare danni: PF effettivi e costo ancora da risolvere richiedono conferme', () => {
  expect(run(owner(), 4, context, { ...request, dealtHp: false }).pcs).toBeUndefined()
  expect(run(owner(), 4, context, { ...request, confirmed: false }).pcs).toBeUndefined()
  for (const damage of [0, -1, NaN, Infinity, 1.5]) expect(run(owner(), 4, { ...context, damage }).pcs).toBeUndefined()
  expect(run(owner(), 4, { ...context, roll: { success: false, crit: false } }).pcs).toBeUndefined()
  expect(run(owner(), 4, { ...context, roll: { success: undefined, crit: false } }).pcs).toBeDefined()
})
it('una conseguenza per bersaglio dello stesso attacco, senza inventare un limite unico per attacco', () => {
  const first = run()
  expect(run(first.pcs![0], first.fear).pcs).toBeUndefined()
  const second = run(first.pcs![0], first.fear, context, { ...request, targetId: 'b' })
  expect(second.pcs?.[0].hope).toBe(2); expect(second.fear).toBe(2)
  expect(second.pcs?.[0].effects?.filter((e) => e.id.startsWith('dread:cruel-strike:'))).toHaveLength(2)
  expect(dreadStrikeUsed(second.pcs![0], 'attack', 'a')).toBe(true)
  expect(dreadStrikeUsed(second.pcs![0], 'attack', 'b')).toBe(true)
})
it('il colpo letale e il critico non impediscono la conseguenza dopo i PF', () => {
  const combat = fight(); combat.adversaries[0].hpMarked = 5; combat.adversaries[0].defeated = true
  expect(run(owner(), 4, { ...context, roll: { success: true, crit: true } }, request, combat).pcs).toBeDefined()
})
it('la fonte deve essere abilitata e nella dotazione, non soltanto posseduta o nominata', () => {
  for (const patch of [{ inLoadout: false }, { permanentVault: true }, { mechanic: undefined }, { usage: { max: 1, used: 0, refresh: 'rest' as const, hopeCost: 0, stressCost: 0, armorCost: 0 } }]) {
    const p = owner(); p.domainCards[0] = { ...p.domainCards[0], ...patch }
    expect(run(p).pcs).toBeUndefined()
  }
  const p = owner(); p.domainCards[0].card = { ...p.domainCards[0].card, level: 8 }
  expect(run(p).pcs).toBeUndefined()
})
it('costo e Paura rappresentabili e disponibili prima della risoluzione', () => {
  for (const fear of [0, -1, NaN, Infinity, 1.5, 13]) expect(run(owner(), fear).pcs).toBeUndefined()
  for (const hope of [0, -1, NaN, Infinity, 1.5]) expect(run({ ...owner(), hope }).pcs).toBeUndefined()
  expect(run({ ...owner(), hope: 1 }, 1)).toMatchObject({ fear: 0, pcs: [{ hope: 0 }] })
})
it('personaggio, gruppo, scontro e bersaglio attuali; nessuna spesa da una scelta obsoleta', () => {
  const p = owner(), c = fight()
  for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: p.hpMax }]) expect(run({ ...p, ...patch }).pcs).toBeUndefined()
  expect(resolveDreadStrike([p], [], c, 4, context, request).pcs).toBeUndefined()
  expect(resolveDreadStrike([p], [p], null, 4, context, request).pcs).toBeUndefined()
  expect(run(p, 4, { ...context, combatId: 'other' }).pcs).toBeUndefined()
  expect(run(p, 4, context, { ...request, targetId: 'missing' }).pcs).toBeUndefined()
})
it('nuovo attacco elimina soltanto i vecchi marker gestiti; azione e copia mantengono la configurazione', () => {
  const first = run().pcs![0]
  const off = moveDomainCard(first, { kind: 'mechanic', cardId: 'o', enabled: false, confirmed: true }).pc!
  expect(dreadStrikeApplied(off, context.id)).toBe(true)
  const on = moveDomainCard(off, { kind: 'mechanic', cardId: 'o', enabled: true, confirmed: true }).pc!
  expect(run(on).pcs).toBeUndefined()
  const next = run(on, 3, { ...context, id: 'attack2' }).pcs![0]
  expect(next.effects?.filter((e) => e.id.startsWith('dread:cruel-strike:'))).toHaveLength(1)
  expect(applyPcEvent(next, 'action').effects).toEqual(owner().effects)
  const file = buildSheetFile([next], { mode: 'shareable', clean: false, includeNotes: false })
  expect(JSON.stringify(file)).not.toContain('GM_ONLY')
  expect(readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0].domainCards[0].mechanic).toBe('dread-cruel-strike')
})
