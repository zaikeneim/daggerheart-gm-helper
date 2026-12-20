import { expect, it, vi } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { applyDowntimeMoves } from './downtime.ts'
import { restExpansion } from './hopeFear.ts'
import { reanimatedRestProblem } from './reanimatedRest.ts'

const pc = (id = 'r', patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: id, hpMarked: 4, hpMax: 6, hf: { transformation: 'reanimated' }, ...patch })

it('blocca tutte le mosse prima del primo dado se il destinatario Rianimato non ha resti confermati', () => {
  const party = [pc('healer', { hf: undefined }), pc()], before = structuredClone(party)
  const rng = vi.fn(() => 0)
  const out = applyDowntimeMoves(party, ['healer', 'r'], { healer: [{ key: 'stress' }, { key: 'wounds', targetId: 'r' }] }, 'short', {}, rng)
  expect(out.pcs).toBeUndefined(); expect(out.problem).toContain('resti'); expect(rng).not.toHaveBeenCalled(); expect(party).toEqual(before)
})

it('conferma del destinatario permette la cura alleata breve e lunga, non quella del curatore', () => {
  const party = [pc('healer', { hf: undefined }), pc()]
  const choices = { healer: [{ key: 'wounds' as const, targetId: 'r', tableValue: 1 }] }
  expect(applyDowntimeMoves(party, ['healer', 'r'], choices, 'short', {}, () => 0, { healer: true }).pcs).toBeUndefined()
  expect(applyDowntimeMoves(party, ['healer', 'r'], choices, 'short', {}, () => 0, { r: true }).pcs?.[1].hpMarked).toBe(2)
  expect(applyDowntimeMoves(party, ['healer', 'r'], choices, 'long', {}, () => 0, { r: true }).pcs?.[1].hpMarked).toBe(0)
})

it('la conferma per un Rianimato non si trasferisce a un altro destinatario', () => {
  const party = [pc(), pc('other')]
  expect(applyDowntimeMoves(party, ['r', 'other'], { r: [{ key: 'wounds', targetId: 'other' }] }, 'long', {}, () => 0, { r: true }).pcs).toBeUndefined()
})

it('Artica non guarisce il Rianimato senza resti, ma conserva gli altri benefici del riposo', () => {
  const owner = pc('r', { community: 'Glaciale', hf: { transformation: 'reanimated', mantle: true } })
  const notes: string[] = []
  expect(restExpansion(owner, 'short', notes)).toMatchObject({ hpMarked: 4, hf: { mantle: false } })
  expect(notes.join(' ')).toContain('resti')
  expect(restExpansion(owner, 'short', [], true).hpMarked).toBe(3)
  expect(restExpansion({ ...owner, hf: undefined }, 'short', []).hpMarked).toBe(3)
})

it('nessun consenso necessario per Stress, Armatura o un Rianimato senza PF da curare', () => {
  const owner = pc('r', { stressMarked: 2, armorMarked: 1 })
  expect(applyDowntimeMoves([owner], ['r'], { r: [{ key: 'stress' }, { key: 'armor' }] }, 'long').pcs?.[0]).toMatchObject({ hpMarked: 4, stressMarked: 0, armorMarked: 0 })
  expect(applyDowntimeMoves([pc('r', { hpMarked: 0 })], ['r'], { r: [{ key: 'wounds' }] }, 'long').pcs?.[0].hpMarked).toBe(0)
})

it('conferme false o malformate non autorizzano una cura e non cambiano gli assenti', () => {
  const absent = pc('absent'), owner = pc()
  expect(reanimatedRestProblem([owner], ['r'], { r: false })).toContain('resti')
  expect(reanimatedRestProblem([owner], ['r'], { r: 'true' } as unknown as Record<string, boolean>)).toContain('resti')
  const out = applyDowntimeMoves([owner, absent], ['r'], { r: [{ key: 'wounds' }] }, 'long', {}, () => 0, { r: true })
  expect(out.pcs?.[1]).toBe(absent)
})
