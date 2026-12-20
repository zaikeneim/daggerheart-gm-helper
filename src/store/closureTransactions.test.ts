// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { newPc, useStore } from './useStore.ts'
import { rollCommandStamp } from './rollCommandGuard.ts'
import { applyGoldTransfer, changeCarriedGold } from './goldStorageActions.ts'
import { applyWeredragonCurse } from './weredragonCurseActions.ts'
import { undoLast, useUndo } from './undo.ts'
import type { AdversaryTemplate } from '../types.ts'

const template: AdversaryTemplate = { id: 'drake', name: 'Inventato', tier: 1, type: 'Standard', difficulty: 10, major: 5, severe: 10, hp: 5, stress: 4, atk: 1, attackName: 'Attacco', range: 'Melee', damage: 'd6', damageType: 'phy', experiences: [], features: [], motives: '', description: '', source: 'custom' }
beforeEach(() => {
  useStore.persist.clearStorage(); useStore.getState().resetAll(); useUndo.setState({ steps: [] })
  useStore.setState({ pcs: [{ ...newPc(), id: 'p', name: 'Inventato', hope: 4, stressMarked: 0, gold: { handfuls: 5, bags: 0, chests: 2, coins: 3 } }], campaign: { ...useStore.getState().campaign, frame: { id: 'reign-of-the-weredragon', name: 'Inventato', source: 'custom', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] } } })
})

it('oro: trasferimento, reload e annullamento conservano entrambe le giacenze', async () => {
  const before = structuredClone(useStore.getState().pcs[0])
  expect(applyGoldTransfer(rollCommandStamp(), 'p', { direction: 'deposit', amount: 2, unit: 'chests', confirmed: true })).toBeNull()
  expect(useStore.getState().pcs[0]).toMatchObject({ gold: { handfuls: 5, chests: 0, coins: 3 }, storedGold: { chests: 2, coins: 0 } })
  await useStore.persist.rehydrate()
  expect(useStore.getState().pcs[0].storedGold?.chests).toBe(2)
  undoLast(); expect(useStore.getState().pcs[0]).toEqual(before)
})

it('oro: custodia obbligatoria prima di altro carico, senza limite rigido al primo superamento', () => {
  const old = useStore.getState().pcs
  expect(changeCarriedGold(rollCommandStamp(), 'p', 1, 'handfuls')).toContain('custodisci')
  expect(useStore.getState().pcs).toBe(old)
  useStore.getState().updatePc('p', { gold: { chests: 1, handfuls: 0, bags: 0 } })
  expect(changeCarriedGold(rollCommandStamp(), 'p', 100, 'handfuls')).toBeNull()
  expect(useStore.getState().pcs[0].gold.chests).toBe(2)
  expect(changeCarriedGold(rollCommandStamp(), 'p', 1, 'coins')).toContain('custodisci')
})

it('oro: conferma obsoleta non sovrascrive risorse o diario', () => {
  const stamp = rollCommandStamp()
  useStore.getState().updatePc('p', { hope: 3 })
  const before = useStore.getState()
  expect(applyGoldTransfer(stamp, 'p', { direction: 'deposit', amount: 1, unit: 'handfuls', confirmed: true })).toBeTruthy()
  expect(useStore.getState().pcs).toBe(before.pcs); expect(useStore.getState().log).toBe(before.log)
})

it('Dracoide: snapshot e istanza si annullano insieme; cura non duplica equipaggiamento', () => {
  useStore.setState({ combat: { id: 'fight', name: 'Inventato', adversaries: [], environment: null, startedAt: 1 } })
  const before = structuredClone({ pcs: useStore.getState().pcs, combat: useStore.getState().combat })
  expect(applyWeredragonCurse(rollCommandStamp(), { kind: 'weredrake', pcId: 'p', choice: 'curse', reactionFailed: true, confirmed: true, location: 'PRIVATE_LOCATION', template, adversaryId: 'cursed' })).toBeNull()
  expect(useStore.getState().pcs[0].gold.chests).toBe(0)
  expect(useStore.getState().combat?.adversaries[0].cursedPcId).toBe('p')
  expect(useStore.getState().log.map((e) => e.text).join('')).not.toContain('PRIVATE_LOCATION')
  const cursed = structuredClone(useStore.getState().pcs[0])
  expect(applyWeredragonCurse(rollCommandStamp(), { kind: 'cure', pcIds: ['p'], method: 'sword', confirmed: true, sourceConfirmed: true, rangeConfirmed: true })).toBeNull()
  expect(useStore.getState().pcs[0]).toMatchObject({ hf: { curse: null }, gold: { chests: 0 }, curseEquipment: cursed.curseEquipment })
  undoLast(); expect(useStore.getState().pcs[0]).toEqual(cursed)
  undoLast(); expect({ pcs: useStore.getState().pcs, combat: useStore.getState().combat }).toEqual(before)
})

it('prevenzione: ultimo Stress del Lupo scatena Furia una volta e si annulla col pagamento', () => {
  useStore.getState().updatePc('p', { stressMax: 6, stressMarked: 3, level: 1, hf: { transformation: 'werewolf', wolfForm: true } })
  const before = structuredClone(useStore.getState().pcs[0]), rng = vi.fn(() => 0)
  const stamp = rollCommandStamp(), request = { kind: 'weredrake' as const, pcId: 'p', choice: 'stress' as const, reactionFailed: true as const, confirmed: true, location: 'Luogo' }
  expect(applyWeredragonCurse(stamp, request, rng)).toBeNull()
  expect(rng).toHaveBeenCalledTimes(1)
  expect(useStore.getState().pcs[0]).toMatchObject({ stressMarked: 6, hpMarked: before.hpMarked, hf: { wolfForm: false } })
  expect(applyWeredragonCurse(stamp, request, rng)).toBeTruthy(); expect(rng).toHaveBeenCalledTimes(1)
  undoLast(); expect(useStore.getState().pcs[0]).toEqual(before)
})

it('prevenzione: un vecchio flag Forma di Lupo su altra trasformazione non scatena Furia', () => {
  useStore.getState().updatePc('p', { stressMax: 6, stressMarked: 3, hf: { transformation: 'ghost', wolfForm: true } })
  const rng = vi.fn(() => 0)
  expect(applyWeredragonCurse(rollCommandStamp(), { kind: 'weredrake', pcId: 'p', choice: 'stress', reactionFailed: true, confirmed: true, location: 'Luogo' }, rng)).toBeNull()
  expect(rng).not.toHaveBeenCalled()
  expect(useStore.getState().pcs[0].hf).toMatchObject({ transformation: 'ghost', wolfForm: true })
})
