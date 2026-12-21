import { create } from 'zustand'
import { useStore } from '../../../store/useStore.ts'
import { notify } from '../../../components/ui/dialogStore.ts'
import { t } from '../../../i18n/i18n.ts'
import type { ActionIntent, ActorRef, SavedResolution, TableAction } from './types.ts'
import { readTableRecovery, writeTableRecovery } from './recovery.ts'

export const TABLE_LAYOUT_KEY = 'cuore-della-tavola:table-layout'

function readLayout(): 'compact' | 'cards' {
  try { return localStorage.getItem(TABLE_LAYOUT_KEY) === 'cards' ? 'cards' : 'compact' } catch { return 'compact' }
}

interface TableUi {
  actor: ActorRef | null
  inspecting: boolean
  action: TableAction | null
  suspended: boolean
  layout: 'compact' | 'cards'
  receipt: SavedResolution | null
  recovered: boolean
  recoveryFailed: boolean
}

/** Selezione e bozze appartengono alla finestra, separati dal salvataggio della campagna. */
export const useTableUi = create<TableUi>(() => {
  const recovery = readTableRecovery()
  return { actor: null, inspecting: false, action: recovery?.action ?? null, suspended: !!recovery, layout: readLayout(), receipt: recovery?.receipt ?? null, recovered: !!recovery?.receipt, recoveryFailed: false }
})

useTableUi.subscribe((state, previous) => {
  if (state.action === previous.action && state.receipt === previous.receipt) return
  const saved = writeTableRecovery(state.action, state.receipt)
  if (state.recoveryFailed === saved) useTableUi.setState({ recoveryFailed: !saved })
})

export function recordTableResolution(actionId: string, receipt: SavedResolution) {
  if (useTableUi.getState().action?.id === actionId) useTableUi.setState({ receipt })
}

export function setTableLayout(layout: TableUi['layout']) {
  useTableUi.setState({ layout })
  try { localStorage.setItem(TABLE_LAYOUT_KEY, layout) } catch { /* La preferenza resta valida nella finestra. */ }
}

export function beginTableAction(intent: ActionIntent): boolean {
  if (useTableUi.getState().action) {
    useTableUi.setState({ suspended: false })
    notify(t('Azione già in corso. Riprendila o chiudila prima di iniziarne un’altra.'), { kind: 'info' })
    return false
  }
  const state = useStore.getState()
  useTableUi.setState({ action: { id: crypto.randomUUID(), campaignId: state.activeCampaignId, combatId: state.combat?.id, intent }, suspended: false, receipt: null, recovered: false })
  return true
}

export function tableActionProblem(action: TableAction): string | null {
  const state = useStore.getState()
  if (state.activeCampaignId !== action.campaignId || state.combat?.id !== action.combatId) return t('Campagna o scontro cambiati. Conserva il risultato e avvia una nuova azione nel contesto attuale.')
  const intent = action.intent
  if (intent.kind === 'player-request' && intent.pcId && !state.pcs.some((pc) => pc.id === intent.pcId && !pc.dead)) return t('Attore non più disponibile. Conserva il risultato e verifica la scena.')
  const actor = intent.kind === 'pc-roll' ? state.pcs.find((pc) => pc.id === intent.preset.pcId) : intent.kind === 'pc-abilities' ? state.pcs.find((pc) => pc.id === intent.actorId) : intent.kind === 'enemy-attack' || intent.kind === 'enemy-feature' ? state.combat?.adversaries.find((enemy) => enemy.id === intent.actorId) : true
  if (!actor || typeof actor === 'object' && ('dead' in actor && actor.dead || 'defeated' in actor && actor.defeated)) return t('Attore non più disponibile. Conserva il risultato e verifica la scena.')
  return null
}
