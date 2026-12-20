import type { ShadowCloudRequest } from '../rules/shadowCloud.ts'
import { applyShadowCloud, endShadowCloud, updateShadowCloudScope } from '../rules/shadowCloud.ts'
import { pcsInPlay } from '../rules/party.ts'
import { LOG_LIMIT, uid, useStore } from './useStore.ts'
import { rollCommandProblem } from './rollCommandGuard.ts'
import { withRestUndo } from './undo.ts'

export function changeShadowCloud(pcId: string, mode: 'create' | 'scope' | 'end', expected: string, request?: ShadowCloudRequest): string | null {
  const stale = rollCommandProblem(expected)
  if (stale) return stale
  const state = useStore.getState(), owners = state.pcs.filter((pc) => pc.id === pcId)
  if (owners.length !== 1) return 'Personaggio non disponibile o identità duplicata.'
  if (mode === 'create' && !pcsInPlay(state.pcs, state.campaign).some((pc) => pc.id === pcId)) return 'Il lanciatore non è nel gruppo attivo.'
  if (mode !== 'end' && !request) return 'Conferma la visibilità e i bersagli della nube.'
  const result = mode === 'create' ? applyShadowCloud(owners[0], state.lastRoll, state.combat, request!)
    : mode === 'scope' ? updateShadowCloudScope(owners[0], state.combat, request!)
      : mode === 'end' ? endShadowCloud(owners[0]) : { problem: 'Comando della nube non valido.' }
  if (!result.pc) return result.problem ?? 'Nube non modificata.'
  withRestUndo(() => useStore.setState({ pcs: state.pcs.map((pc) => pc.id === pcId ? result.pc! : pc),
    log: [{ id: uid('log'), ts: Date.now(), kind: 'note' as const, text: result.note! }, ...state.log].slice(0, LOG_LIMIT),
  }), useStore, [], 'Nube di Tenebra')
  return null
}
