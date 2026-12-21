// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { readTableRecovery, TABLE_RECOVERY_KEY, writeTableRecovery } from './recovery.ts'
import type { SavedResolution, TableAction } from './types.ts'

const action: TableAction = { id: 'a', campaignId: 'c', combatId: 'fight', intent: { kind: 'pc-roll', preset: { pcId: 'p', kind: 'attack', weaponSlot: 'primary' } } }
const receipt: SavedResolution = { resolutionKind: 'pc-roll', eventId: 'roll', campaignId: 'c', combatId: 'fight', actorId: 'p', targetId: 'e', total: 15, outcome: 'Esito sintetico', damage: 10, melee: true, hit: true, applied: false, special: false }
beforeEach(() => sessionStorage.clear())

it('recupera mosse ambientali per ID e rifiuta indici o ricevute applicabili come danno', () => {
  const pending: TableAction = { ...action, intent: { kind: 'environment-action', environmentId: 'environment', featureIndex: 0 } }
  const applied: SavedResolution = { ...receipt, resolutionKind: 'environment-effect', hit: false, applied: true, damage: undefined, actorId: undefined, targetId: undefined }
  writeTableRecovery(pending, applied)
  expect(readTableRecovery()).toEqual({ action: pending, receipt: applied })
  for (const payload of [
    { action: { ...pending, intent: { ...pending.intent, featureIndex: -1 } }, receipt: null },
    { action: { ...pending, intent: { ...pending.intent, featureIndex: 0.5 } }, receipt: null },
    { action: pending, receipt: { ...applied, damage: 4 } },
    { action: pending, receipt: { ...applied, applied: false } },
  ]) {
    sessionStorage.setItem(TABLE_RECOVERY_KEY, JSON.stringify({ version: 1, ...payload }))
    expect(readTableRecovery()).toBeNull()
  }
})

it('riprende la richiesta pubblicata e rifiuta identificatori non testuali', () => {
  const pending: TableAction = { ...action, intent: { kind: 'player-request', pcId: 'p', requestId: 'request' } }
  writeTableRecovery(pending, null)
  expect(readTableRecovery()).toEqual({ action: pending, receipt: null })
  sessionStorage.setItem(TABLE_RECOVERY_KEY, JSON.stringify({ version: 1, action: { ...pending, intent: { ...pending.intent, requestId: 3 } }, receipt: null }))
  expect(readTableRecovery()).toBeNull()
})

it('round-trip della ricevuta senza stato di campagna duplicato', () => {
  expect(writeTableRecovery(action, receipt)).toBe(true)
  expect(readTableRecovery()).toEqual({ action, receipt })
  writeTableRecovery(null, null)
  expect(readTableRecovery()).toBeNull()
})

it.each(['{', '{}', '{"version":9}', '{"version":1,"action":null,"receipt":null}'])('scarta recovery corrotto %s', (raw) => {
  sessionStorage.setItem(TABLE_RECOVERY_KEY, raw)
  expect(readTableRecovery()).toBeNull()
})

it('rifiuta contesto incrociato, importi frazionari e intent non supportati', () => {
  for (const payload of [
    { action, receipt: { ...receipt, campaignId: 'other' } },
    { action, receipt: { ...receipt, damage: 1.5 } },
    { action: { ...action, intent: { kind: 'unknown' } }, receipt },
  ]) {
    sessionStorage.setItem(TABLE_RECOVERY_KEY, JSON.stringify({ version: 1, ...payload }))
    expect(readTableRecovery()).toBeNull()
  }
})
