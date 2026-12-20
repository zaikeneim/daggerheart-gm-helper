import { FRAME_PRESETS, presetFor } from '../rules/campaign.ts'
import { prepareReanimatedRebirth, type ReanimatedRebirthRequest } from '../rules/reanimatedLoadout.ts'
import { LOG_LIMIT, uid, useStore } from './useStore.ts'
import { rollCommandProblem } from './rollCommandGuard.ts'
import { withRestUndo } from './undo.ts'

export function applyReanimatedRebirth(pcId: string, request: ReanimatedRebirthRequest, expected: string): string | null {
  const stale = rollCommandProblem(expected)
  if (stale) return stale
  const state = useStore.getState()
  if (presetFor(state.campaign.frame?.id) !== FRAME_PRESETS['dark-heart-of-andaluria']) return 'La rinascita con dotazione ridotta richiede il modello Il Cuore Oscuro di Andaluria.'
  const owners = state.pcs.filter((pc) => pc.id === pcId)
  if (owners.length !== 1) return 'Personaggio non disponibile o identità duplicata.'
  const result = prepareReanimatedRebirth(owners[0], request)
  if (!result.pc) return result.problem ?? 'Rinascita non applicata.'
  withRestUndo(() => useStore.setState({ pcs: state.pcs.map((pc) => pc.id === pcId ? result.pc! : pc),
    log: [{ id: uid('log'), ts: Date.now(), kind: 'note' as const, text: result.note! }, ...state.log].slice(0, LOG_LIMIT),
  }), useStore, [], 'Risveglio del Rianimato')
  return null
}
