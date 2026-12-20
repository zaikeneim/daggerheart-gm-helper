import { describe, expect, it } from 'vitest'
import type { PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { DREAD_ADVANCED_CARDS } from './dreadCatalog.ts'
import { moveDomainCard } from './domainCardMoves.ts'
import { applyPcEvent } from './effects.ts'
import { activeDomainMechanic, domainMechanicFor } from './domainMechanics.ts'
import { buildSheetFile, cleanTableState, readSheetFile, sanitizePc, withFreshIds } from './pcSheet.ts'
import { activateDreadState, dreadStateActive, dreadStateTokens, reduceLiminalAttack, type DreadStateKey } from './dreadStates.ts'

const owned = (key: DreadStateKey): PcDomainCard => {
  const d = DREAD_ADVANCED_CARDS[key]
  return { id: 'owned', card: { id: 'raw', name: d.name, domain: 'Terrore', level: d.level, type: d.type, recallCost: d.recall, source: 'import', text: 'Testo originale di prova.' }, exhausted: false, tokens: 3, inLoadout: true }
}
const hero = (key: DreadStateKey): PC => ({ ...newPc(), id: 'p', domainCards: [owned(key)] })

describe.each(['dread-liminal-veil', 'dread-dread-mastery', 'dread-dark-army'] as const)('%s: adozione senza ricariche', (key) => {
  it('trasferisce il consumo anche dalle copie in riserva, conserva gettoni e limiti delle altre carte', () => {
    const p = hero(key), other = { ...owned(key), id: 'copy', inLoadout: false, usage: { max: 2, used: 1, refresh: 'session' as const, hopeCost: 2, stressCost: 0, armorCost: 0 } }
    p.domainCards.push(other); const before = structuredClone(p)
    const adopted = moveDomainCard(p, { kind: 'mechanic', cardId: 'owned', enabled: true, confirmed: true }).pc!
    expect(adopted.resources?.find((r) => r.id.includes(':use:'))).toMatchObject({ current: 0, max: 1, refresh: key === 'dread-dark-army' ? 'longRest' : 'rest' })
    expect(adopted.domainCards[0]).toMatchObject({ mechanic: key, tokens: 3 }); expect(adopted.domainCards[1].usage).toEqual({ ...other.usage, used: 0 })
    expect(p).toEqual(before)
  })
  it('disattivare e riattivare dopo il riposo non consuma una vecchia annotazione già migrata', () => {
    const p = hero(key); p.domainCards.push({ ...owned(key), id: 'copy', exhausted: true, inLoadout: false })
    const adopted = moveDomainCard(p, { kind: 'mechanic', cardId: 'owned', enabled: true, confirmed: true }).pc!
    const rested = applyPcEvent(adopted, key === 'dread-dark-army' ? 'longRest' : 'shortRest')
    const off = moveDomainCard(rested, { kind: 'mechanic', cardId: 'owned', enabled: false, confirmed: true }).pc!
    const next = moveDomainCard(off, { kind: 'mechanic', cardId: 'owned', enabled: true, confirmed: true }).pc!
    expect(next.resources?.find((r) => r.id.includes(':use:'))?.current).toBe(1)
    expect(next.domainCards[1].exhausted).toBe(false)
  })
  it('fallisce senza cancellare il consumo quando manca spazio per la riserva dedicata', () => {
    const p = hero(key); p.domainCards[0].exhausted = true
    p.resources = Array.from({ length: 100 }, (_, i) => ({ id: `test-${i}`, name: 'Prova', source: 'GM', max: 1, current: 1, refresh: 'manual' as const }))
    const result = moveDomainCard(p, { kind: 'mechanic', cardId: 'owned', enabled: true, confirmed: true })
    expect(result.pc).toBeUndefined(); expect(p.domainCards[0].exhausted).toBe(true)
  })
})

it.each(['dread-liminal-veil', 'dread-spectral-mist', 'dread-dread-mastery', 'dread-dark-army', 'dread-savor-anguish', 'dread-dread-avatar', 'dread-invoke-torment'] as const)('%s: identità e importazione non eseguono il testo arbitrario', (key) => {
  const p = hero(key), c = p.domainCards[0]
  expect(domainMechanicFor(c.card)).toBe(key)
  const adopted = moveDomainCard(p, { kind: 'mechanic', cardId: 'owned', enabled: true, confirmed: true }).pc!
  expect(activeDomainMechanic(adopted, key)?.id).toBe('owned')
  expect((sanitizePc(adopted) as PC).domainCards[0].mechanic).toBe(key)
  for (const patch of [{ level: c.card.level + 1 }, { name: `${c.card.name} falsa` }, { domain: 'Codex' }]) expect(domainMechanicFor({ ...c.card, ...patch })).toBeUndefined()
})

it('scheda completa e copia conservano stato e ricevuta; scheda pulita non ricrea gettoni', () => {
  const key = 'dread-liminal-veil', p = hero(key)
  p.domainCards[0].mechanic = key
  const active = activateDreadState([p], [p], 'p', key, { confirmed: true, fear: 4 }).pcs![0]
  const spent = reduceLiminalAttack([active], [active], 'p', { eventId: 'attack', tokens: 1, confirmed: true }).pcs![0]
  const file = buildSheetFile([spent], { mode: 'complete', clean: false, includeNotes: true })
  const restored = readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0], copied = withFreshIds(restored)
  expect(dreadStateActive(restored, key)).toBe(true); expect(dreadStateTokens(restored, key)).toBe(3)
  expect(copied.id).not.toBe(restored.id); expect(dreadStateActive(copied, key)).toBe(true); expect(dreadStateTokens(copied, key)).toBe(3)
  expect(copied.effects?.find((e) => e.cardId)?.cardId).toBe(copied.domainCards[0].id)
  expect(reduceLiminalAttack([copied], [copied], copied.id, { eventId: 'attack', tokens: 1, confirmed: true }).pcs).toBeUndefined()
  const clean = cleanTableState(spent)
  expect(dreadStateActive(clean, key)).toBe(false); expect(dreadStateTokens(clean, key)).toBe(0)
  expect(clean.resources?.find((r) => r.id.includes(':use:'))?.current).toBe(1)
})

it('la copia conserva anche il risultato Terrore pagato e il Muro di A; la scheda pulita li azzera', () => {
  const p = hero('dread-liminal-veil'), cardId = p.domainCards[0].id
  p.classState = { dreadSpells: { wall: { id: 'wall', cardId, combatId: 'combat' }, pending: { id: 'paid', mechanic: 'dread-withering-bolt', cardId, combatId: 'combat', targetIds: ['enemy'], roll: { hope: 9, fear: 2, modifier: 1, extra: 0, advantageDice: [], advantageApplied: 0, total: 12, difficulty: 10, withHope: true, crit: false, success: true, outcome: 'successHope' }, trait: 'knowledge', traitDice: 1, paidSignature: 'firma originale pagata', targetSignature: 'bersaglio originale', notes: ['Costo già pagato'] } } }
  const copied = withFreshIds(p), paid = copied.classState?.dreadSpells?.pending
  expect(paid?.paidSignature).toBe('firma originale pagata'); expect(paid?.roll).toEqual(p.classState.dreadSpells!.pending!.roll)
  expect(paid?.cardId).toBe(copied.domainCards[0].id); expect(copied.classState?.dreadSpells?.wall?.cardId).toBe(copied.domainCards[0].id)
  expect(cleanTableState(p).classState?.dreadSpells).toBeUndefined()
})
