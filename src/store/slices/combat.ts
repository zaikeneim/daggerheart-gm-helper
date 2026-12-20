/** Scontri preparati e scontro in corso */
import { addMark } from '../../rules/hopeFear.ts'
import { newPace } from '../../rules/variants.ts'
import { uid, makeInstance, type State, type StoreSet, type StoreGet } from '../core.ts'
import type { AdversaryInstance } from '../../types.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { resetGmTurn } from '../../rules/adversaryActions.ts'

export const combatSlice = (set: StoreSet, get: StoreGet): Pick<State, 'saveEncounter' | 'removeEncounter' | 'startCombat' | 'addToCombat' | 'updateInstance' | 'applyMark' | 'removeInstance' | 'newGmTurn' | 'setPace' | 'setStage' | 'endCombat'> => ({
  saveEncounter: (plan) =>
    set((s) => ({
      encounters: s.encounters.some((e) => e.id === plan.id) ? s.encounters.map((e) => (e.id === plan.id ? plan : e)) : [...s.encounters, plan],
    })),
  removeEncounter: (id) => set((s) => ({ encounters: s.encounters.filter((e) => e.id !== id) })),

  startCombat: (name, templates, environment, damageBoost = 0) => {
    const adversaries: AdversaryInstance[] = []
    for (const { template, count } of templates) {
      for (let i = 1; i <= count; i++) adversaries.push(makeInstance(template, count > 1 ? `${template.name} ${i}` : template.name))
    }
    set((s) => {
      const mode = s.settings.pace ?? 'spotlight'
      const pace = mode === 'spotlight' ? undefined : newPace(mode, pcsInPlay(s.pcs, s.campaign).map((p) => ({ id: p.id, name: p.name, agility: p.traits.agility })), s.settings.actionTokens ?? 3)
      return {
        combat: { id: uid('combat'), name, adversaries, environment, startedAt: Date.now(), ...(Number.isSafeInteger(damageBoost) && damageBoost > 0 ? { damageBoost: Math.min(20, damageBoost) } : {}), ...(pace ? { pace } : {}) },
        pcs: s.pcs.map((p) => ({ ...p, spotlight: 0 })),
      }
    })
    get().addLog('combat', `Inizia lo scontro: ${name} (${adversaries.length} avversari)`)
  },
  addToCombat: (template, count) => {
    const combat = get().combat
    if (!combat) return
    const existing = combat.adversaries.filter((a) => a.template.id === template.id).length
    const added = Array.from({ length: count }, (_, i) => makeInstance(template, `${template.name} ${existing + i + 1}`))
    set({ combat: { ...combat, adversaries: [...combat.adversaries, ...added] } })
  },
  updateInstance: (id, patch) => {
    const combat = get().combat
    if (!combat) return
    set({ combat: { ...combat, adversaries: combat.adversaries.map((a) => (a.id === id ? { ...a, ...patch } : a)) } })
  },
  applyMark: (instId, mark) => {
    const combat = get().combat
    if (!combat) return
    set({ combat: { ...combat, adversaries: addMark(combat.adversaries, instId, mark) } })
  },
  removeInstance: (id) => {
    const combat = get().combat
    if (!combat) return
    set({ combat: { ...combat, adversaries: combat.adversaries.filter((a) => a.id !== id) } })
  },
  newGmTurn: () => {
    const combat = get().combat
    if (!combat) return
    set({ combat: resetGmTurn(combat) })
  },
  setPace: (pace) => {
    const combat = get().combat
    if (!combat) return
    const { pace: _old, ...rest } = combat
    set({ combat: pace ? { ...rest, pace } : rest })
  },
  setStage: (stage) => {
    const combat = get().combat
    if (!combat) return
    const { stage: _old, ...rest } = combat
    set({ combat: stage ? { ...rest, stage } : rest })
  },
  endCombat: () => {
    const combat = get().combat
    if (!combat) return
    const defeated = combat.adversaries.filter((a) => a.defeated).length
    get().addLog('combat', `Fine scontro: ${combat.name} (${defeated}/${combat.adversaries.length} avversari sconfitti)`, { defeated })
    // fine scena: terminano posizioni marziali e Manto del Patrono
    get().endScene()
    set({ combat: null })
  },
})
