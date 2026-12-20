import { describe, expect, it, vi } from 'vitest'
import type { Countdown, PcEffect } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary, blankEnvironment } from '../store/factories.ts'
import { conditionSources } from './effects.ts'
import { resolveEnvironmentAction, type EnvironmentActionRequest, type EnvironmentActionState } from './environmentAction.ts'

const effect = (): PcEffect => ({ id: 'environment-effect', name: 'Effetto originale di prova', source: 'Ambiente originale', expires: 'scene', conditions: ['vulnerable'], modifiers: { evasion: -2 } })
const fixture = (): EnvironmentActionState => ({
  fear: 5,
  pcs: [{ ...newPc(), id: 'pc', name: 'PG originale', conditions: ['vulnerable'], effects: [{ id: 'other', name: 'Altra fonte', source: 'Prova', expires: 'manual', conditions: ['vulnerable'] }] }],
  countdowns: [{ id: 'clock', name: 'Conto originale', start: 3, current: 2, mode: 'standard', kind: 'normal', longTerm: false, trigger: 'Innesco originale', beats: {}, triggeredTimes: 0 }],
  combat: { id: 'combat', name: 'Scontro originale', environment: null, adversaries: [], startedAt: 0 },
  adversaries: [{ ...blankAdversary(), id: 'template', name: 'Avversario originale' }],
  environments: [{ ...blankEnvironment(), id: 'environment', features: [
    { kind: 'Action', name: 'Azione originale', text: 'Testo originale non interpretato.', fearCost: 2 },
    { kind: 'Reaction', name: 'Reazione originale', text: 'Reazione originale.', fearCost: 1 },
    { kind: 'Passive', name: 'Passiva originale', text: 'Nessun costo volontario.' },
  ] }],
})
const request = (): EnvironmentActionRequest => ({ environmentId: 'environment', featureIndex: 0, confirmed: true, links: {
  countdown: { id: 'clock', ticks: 2 },
  effect: { pcId: 'pc', effect: effect() },
  adversary: { templateId: 'template', instanceId: 'summoned' },
} })
const frozen = <T>(value: T): T => {
  if (value && typeof value === 'object') { Object.freeze(value); for (const nested of Object.values(value)) frozen(nested) }
  return value
}

describe('mossa ambientale con conseguenze esplicite', () => {
  it('prepara costo, conto, effetto indipendente e nuova istanza in una sola patch senza mutare input o tirare dadi', () => {
    const state = frozen(fixture()), command = frozen(request()), before = structuredClone(state), random = vi.spyOn(Math, 'random')
    const result = resolveEnvironmentAction(state, command)
    expect(result.problem).toBeUndefined()
    expect(result.patch?.fear).toBe(3)
    expect(result.patch?.countdowns[0]).toMatchObject({ current: 0, triggeredTimes: 1 })
    expect(conditionSources(result.patch!.pcs[0]).filter((entry) => entry.condition === 'vulnerable')).toHaveLength(3)
    expect(result.patch?.pcs[0].effects?.find((entry) => entry.id === 'other')).toEqual(state.pcs[0].effects![0])
    expect(result.patch?.pcs[0].effects?.find((entry) => entry.id === 'environment-effect')).toMatchObject({ expires: 'scene', modifiers: { evasion: -2 } })
    expect(result.patch?.combat?.adversaries).toEqual([{ id: 'summoned', label: 'Avversario originale', template: state.adversaries[0], hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }])
    expect(result.patch?.combat?.adversaries[0].template).not.toBe(state.adversaries[0])
    expect(result.notes).toHaveLength(4)
    expect(result.notes?.join(' ')).not.toContain(state.environments[0].features[0].text)
    expect(random).not.toHaveBeenCalled(); random.mockRestore()
    expect(state).toEqual(before)
  })
  it('senza collegamenti paga soltanto il costo e non deduce conseguenze dal testo', () => {
    const state = fixture(), result = resolveEnvironmentAction(state, { ...request(), links: undefined })
    expect(result.patch).toEqual({ fear: 3, pcs: state.pcs, countdowns: state.countdowns, combat: state.combat })
    expect(result.patch?.pcs).toBe(state.pcs); expect(result.patch?.countdowns).toBe(state.countdowns); expect(result.patch?.combat).toBe(state.combat)
  })
  it('consente una reazione confermata e un ambiente senza scontro quando non aggiunge avversari', () => {
    const state = { ...fixture(), combat: null }, result = resolveEnvironmentAction(state, { ...request(), featureIndex: 1, links: undefined })
    expect(result.patch?.fear).toBe(4); expect(result.patch?.combat).toBeNull()
  })
  it('rispetta la pausa e il riavvio dei conti attraverso il risolutore esistente', () => {
    for (const [mode, paused, start, current] of [['loop', false, 3, 3], ['increasing', false, 4, 4], ['decreasing', false, 2, 2], ['standard', true, 3, 2]] as const) {
      const state = fixture(); state.countdowns[0] = { ...state.countdowns[0], mode, paused }
      expect(resolveEnvironmentAction(state, { ...request(), links: { countdown: { id: 'clock', ticks: 2 } } }).patch?.countdowns[0]).toMatchObject({ start, current })
    }
  })
  it('non rimpiazza una fonte esistente con lo stesso identificativo', () => {
    const state = fixture(), command = request(); command.links!.effect!.effect.id = 'other'
    expect(resolveEnvironmentAction(state, command)).toEqual({ problem: expect.stringMatching(/Identificativo.*già usato/) })
    expect(state.pcs[0].effects).toHaveLength(1)
  })
  it.each([0, 1])('non paga con Paura insufficiente: riserva %i', (fear) => {
    expect(resolveEnvironmentAction({ ...fixture(), fear }, request())).toEqual({ problem: expect.stringMatching(/Paura insufficiente/) })
  })
})

describe('preflight ambientale prima della spesa', () => {
  const invalidRequests: [string, (command: EnvironmentActionRequest) => void][] = [
    ['conferma assente', (command) => { command.confirmed = false }],
    ['ambiente rimosso', (command) => { command.environmentId = 'removed' }],
    ['indice negativo', (command) => { command.featureIndex = -1 }],
    ['indice frazionario', (command) => { command.featureIndex = 0.5 }],
    ['caratteristica rimossa', (command) => { command.featureIndex = 99 }],
    ['passiva', (command) => { command.featureIndex = 2 }],
    ['conto rimosso', (command) => { command.links!.countdown!.id = 'removed' }],
    ['avanzamento frazionario', (command) => { command.links!.countdown!.ticks = 0.5 }],
    ['avanzamento non finito', (command) => { command.links!.countdown!.ticks = Infinity }],
    ['PG rimosso', (command) => { command.links!.effect!.pcId = 'removed' }],
    ['modello rimosso', (command) => { command.links!.adversary!.templateId = 'removed' }],
    ['istanza senza id', (command) => { command.links!.adversary!.instanceId = '' }],
    ['istanza con id PG', (command) => { command.links!.adversary!.instanceId = 'pc' }],
    ['effetto senza id', (command) => { command.links!.effect!.effect.id = '' }],
    ['effetto senza fonte', (command) => { command.links!.effect!.effect.source = '' }],
    ['modificatore da non troncare', (command) => { command.links!.effect!.effect.modifiers!.evasion = 0.5 }],
    ['modificatore da non limitare', (command) => { command.links!.effect!.effect.modifiers!.evasion = -21 }],
    ['modificatore non finito', (command) => { command.links!.effect!.effect.modifiers!.evasion = NaN }],
    ['tratto inesistente', (command) => { Object.assign(command.links!.effect!.effect.modifiers!, { traits: { nonexistent: 2 } }) }],
    ['scadenza inesistente', (command) => { Object.assign(command.links!.effect!.effect, { expires: 'never' }) }],
    ['condizione inesistente', (command) => { Object.assign(command.links!.effect!.effect, { conditions: ['poisoned'] }) }],
    ['condizione duplicata', (command) => { command.links!.effect!.effect.conditions.push('vulnerable') }],
    ['collegamento sconosciuto', (command) => { Object.assign(command.links!, { unknown: {} }) }],
    ['collegamento nullo', (command) => { Object.assign(command.links!, { effect: null }) }],
    ['gruppo collegamenti nullo', (command) => { Object.assign(command, { links: null }) }],
  ]
  it.each(invalidRequests)('rifiuta %s senza patch parziale', (_, invalidate) => {
    const state = frozen(fixture()), before = structuredClone(state), command = request(); invalidate(command)
    expect(resolveEnvironmentAction(state, command)).toEqual({ problem: expect.any(String) })
    expect(state).toEqual(before)
  })
  it.each([
    ['Paura frazionaria', (state: EnvironmentActionState) => { state.fear = 2.5 }],
    ['Paura fuori limite', (state: EnvironmentActionState) => { state.fear = 13 }],
    ['costo negativo', (state: EnvironmentActionState) => { state.environments[0].features[0].fearCost = -1 }],
    ['costo frazionario', (state: EnvironmentActionState) => { state.environments[0].features[0].fearCost = 0.5 }],
    ['costo nullo', (state: EnvironmentActionState) => { Object.assign(state.environments[0].features[0], { fearCost: null }) }],
    ['costo Stress senza riserva', (state: EnvironmentActionState) => { state.environments[0].features[0].stressCost = 1 }],
    ['PG duplicato', (state: EnvironmentActionState) => { state.pcs.push(state.pcs[0]) }],
    ['conto duplicato', (state: EnvironmentActionState) => { state.countdowns.push(state.countdowns[0]) }],
    ['ambiente duplicato', (state: EnvironmentActionState) => { state.environments.push(state.environments[0]) }],
    ['modello duplicato', (state: EnvironmentActionState) => { state.adversaries.push(state.adversaries[0]) }],
    ['scontro terminato', (state: EnvironmentActionState) => { state.combat = null }],
    ['conto corrotto', (state: EnvironmentActionState) => { state.countdowns[0].triggeredTimes = -1 }],
    ['modello corrotto', (state: EnvironmentActionState) => { state.adversaries[0].hp = 0 }],
    ['dado attacco corrotto', (state: EnvironmentActionState) => { state.adversaries[0].atkDice = 'non è un dado' }],
    ['effetti destinatario duplicati', (state: EnvironmentActionState) => { state.pcs[0].effects!.push(state.pcs[0].effects![0]) }],
    ['istanza duplicata', (state: EnvironmentActionState) => { state.combat!.adversaries.push({ id: 'summoned', label: 'Presente', template: state.adversaries[0], hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }) }],
  ] as const)('rifiuta %s prima di applicare le altre due conseguenze', (_, invalidate) => {
    const state = fixture(); invalidate(state); const before = structuredClone(state)
    expect(resolveEnvironmentAction(state, request())).toEqual({ problem: expect.any(String) })
    expect(state).toEqual(before)
  })
  it('rifiuta un avanzamento che farebbe traboccare il ciclo crescente', () => {
    const state = fixture(); state.countdowns[0] = { ...state.countdowns[0], mode: 'increasing', start: Number.MAX_SAFE_INTEGER }
    expect(resolveEnvironmentAction(state, request())).toEqual({ problem: expect.stringMatching(/valori sicuri/) })
  })
  it('ammette un conto decrescente terminato senza inventare altre conseguenze dal testo', () => {
    const state = fixture(); state.countdowns[0] = { ...state.countdowns[0], start: 1, current: 1, mode: 'decreasing' } satisfies Countdown
    const result = resolveEnvironmentAction(state, { ...request(), links: { countdown: { id: 'clock', ticks: 1 } } })
    expect(result.patch?.countdowns[0]).toMatchObject({ start: 0, current: 0, triggeredTimes: 1 })
    expect(result.patch?.combat?.adversaries).toHaveLength(0)
  })
})
