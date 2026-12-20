import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { startUndoRecorder, undoLast, useUndo } from './undo.ts'
import { newPc } from './core.ts'
import { useStore } from './useStore.ts'
import { emptyCampaign } from '../rules/campaign.ts'
import { allyHopePool, allyHopeProblem, spendAllyHope, type WeredragonState } from '../rules/weredragon.ts'
import type { Campaign, PC } from '../types.ts'

/** Alleato potente, scena con Forlorne e PG inventati. */
const scene = (patch: Partial<NonNullable<WeredragonState['scene']>> = {}): WeredragonState => ({ version: 1, revision: 1, weapons: [], scene: { id: 'scene', combatId: null, bossIds: [], allyHope: 3, allyReady: true, appearance: 1, rewarded: [], ...patch } })
const campaign = (weredragon: WeredragonState | undefined = scene()): Campaign => ({ ...emptyCampaign(), ...(weredragon ? { weredragon } : {}) })
const guardian = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'g', name: 'Guardiano inventato', classId: 'guardian', subclass: '', coreRules: 'manual', hope: 1, armorMarked: 3, armor: { id: 'a', name: 'Armatura inventata', source: 'custom', tier: 1, baseScore: 4, baseMajor: 6, baseSevere: 12, feature: '' }, ...patch })

describe('riserva dell’alleato potente', () => {
  it('disponibile solo nella scena con Forlorne, con l’alleato cosciente e un PG capace', () => {
    expect(allyHopePool(campaign(), guardian())).toBe(3)
    expect(allyHopePool(campaign(scene({ allyReady: false })), guardian())).toBe(0)
    expect(allyHopePool(campaign({ ...scene(), scene: null }), guardian())).toBe(0)
    expect(allyHopePool(emptyCampaign(), guardian())).toBe(0)
    expect(allyHopePool(campaign(), guardian({ unconscious: true }))).toBe(0)
  })
  it('contributo totale o parziale entro il costo, con portata confermata', () => {
    expect(allyHopeProblem(campaign(), guardian(), 3, 3, true)).toBeNull()
    expect(allyHopeProblem(campaign(), guardian(), 2, 3, true)).toBeNull()
    expect(allyHopeProblem(campaign(), guardian(), 4, 3, true)).toContain('superare')
    expect(allyHopeProblem(campaign(), guardian(), 2, 3, false)).toContain('Lontana')
    expect(allyHopeProblem(campaign(scene({ allyHope: 1 })), guardian(), 2, 3, true)).toContain('insufficiente')
    expect(spendAllyHope(campaign(), 2).weredragon?.scene?.allyHope).toBe(1)
  })
})

describe('privilegio nativo pagato con la riserva condivisa', () => {
  let clock = 0, stop: () => void = () => {}
  beforeEach(() => { useStore.getState().resetAll(); useUndo.setState({ steps: [] }); clock = 0; stop = startUndoRecorder(useStore, () => clock, () => false) })
  afterEach(() => stop())
  it('un’unica azione paga la parte del PG e quella dell’alleato; l’Undo le ripristina insieme', () => {
    useStore.setState({ pcs: [guardian()], campaign: campaign() })
    clock = 5000
    const done = useStore.getState().actPcClass('g', { kind: 'corePower', request: { powerId: 'guardian-hope', confirmed: true, allyHope: 2, allyFar: true } })
    expect(done.problem).toBeUndefined()
    const s = useStore.getState()
    expect(s.pcs[0]).toMatchObject({ hope: 0, armorMarked: 1 })
    expect(s.campaign.weredragon?.scene?.allyHope).toBe(1)
    undoLast()
    expect(useStore.getState().pcs[0]).toMatchObject({ hope: 1, armorMarked: 3 })
    expect(useStore.getState().campaign.weredragon?.scene?.allyHope).toBe(3)
  })
  it('alleato incosciente o portata non confermata: nessun costo pagato', () => {
    useStore.setState({ pcs: [guardian()], campaign: campaign(scene({ allyReady: false })) })
    expect(useStore.getState().actPcClass('g', { kind: 'corePower', request: { powerId: 'guardian-hope', confirmed: true, allyHope: 2, allyFar: true } }).problem).toBeTruthy()
    useStore.setState({ campaign: campaign() })
    expect(useStore.getState().actPcClass('g', { kind: 'corePower', request: { powerId: 'guardian-hope', confirmed: true, allyHope: 2 } }).problem).toContain('Lontana')
    expect(useStore.getState().pcs[0]).toMatchObject({ hope: 1, armorMarked: 3 })
    expect(useStore.getState().campaign.weredragon?.scene?.allyHope).toBe(3)
  })
})
