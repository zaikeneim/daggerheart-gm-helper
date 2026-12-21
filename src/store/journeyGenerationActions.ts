import { doomActive } from '../rules/hopeFear.ts'
import { journeyEncountersAvailable } from '../rules/journeyEncounters.ts'
import { beginJourneyGeneration, journeyGenerationProblem, stepJourneyGeneration, type JourneyGenerationDraft, type JourneyGenerationKind, type JourneyGenerationRequest } from '../rules/journeyGeneration.ts'
import { JOURNEY_GENERATION_LABELS } from '../rules/journeyLabels.ts'
import { parseJourneyTables, type JourneyTables } from '../rules/journeyTables.ts'
import { pcsInPlay } from '../rules/party.ts'
import type { Rng } from '../rules/dice.ts'
import type { CampaignLocation } from '../types.ts'
import { hopeMax } from './core.ts'
import { rollCommandProblem } from './rollCommandGuard.ts'
import { withRestUndo } from './undo.ts'
import { LOG_LIMIT, uid, useStore } from './useStore.ts'
import { t } from '../i18n/i18n.ts'

export interface JourneyGenerationSave { confirmed: boolean; name: string; optionalRewardIds: string[] }

/** Impronta delle tabelle importate e della Rovina usate per preparare la bozza. */
function receiptOf(kind: JourneyGenerationKind, doom2: boolean, source: string): string {
  let hash = 2166136261
  for (let i = 0; i < source.length; i++) hash = Math.imul(hash ^ source.charCodeAt(i), 16777619) >>> 0
  return JSON.stringify({ kind, doom2, tables: `${source.length}:${hash.toString(16)}` })
}

function currentTables(): { tables?: JourneyTables; source: string; problem?: string } {
  const campaign = useStore.getState().campaign
  if (!journeyEncountersAvailable(campaign)) return { source: '', problem: t('La generazione richiede il modello Cammino verso l’Orizzonte.') }
  const source = campaign.frame?.sections?.mechanics ?? ''
  const parsed = parseJourneyTables(source)
  return parsed.tables ? { tables: parsed.tables, source } : { source, problem: parsed.problem ?? t('Tabelle del Cammino non disponibili.') }
}

/** Nessun dado: la bozza registra solo l’ordine dei tiri e la Rovina 2 attiva in questo momento. */
export function prepareJourneyGenerationCommand(expected: string, kind: JourneyGenerationKind): { draft?: JourneyGenerationDraft; receipt?: string; problem?: string } {
  const stale = rollCommandProblem(expected)
  if (stale) return { problem: stale }
  if (kind !== 'region' && kind !== 'sanctuary') return { problem: t('Tipo di generazione non valido.') }
  const { tables, source, problem } = currentTables()
  if (!tables) return { problem }
  const doom2 = kind === 'region' && doomActive(useStore.getState().campaign.trackers ?? [], 'doom-2')
  return { draft: beginJourneyGeneration(kind, doom2), receipt: receiptOf(kind, doom2, source) }
}

/** Un tiro alla volta; la bozza resta nel dialogo finché il GM non salva. */
export function stepJourneyGenerationCommand(expected: string, draft: JourneyGenerationDraft, request: JourneyGenerationRequest, rng: Rng = Math.random): { draft?: JourneyGenerationDraft; problem?: string } {
  const stale = rollCommandProblem(expected)
  if (stale) return { problem: stale }
  const { tables, problem } = currentTables()
  if (!tables) return { problem }
  return stepJourneyGeneration(draft, tables, request, rng)
}

const REWARD_NOTE = { 'fear-per-pc': t('+1 Paura al GM per ogni PG'), 'hope-per-pc': t('+1 Speranza a ogni PG') } as const

function locationMarkdown(draft: JourneyGenerationDraft, applied: string[]): string {
  const lines = draft.results.map((row) => {
    const reward = row.optionalReward ? t(' _Premio facoltativo quando l’incontro avviene: {REWARD_NOTE}{part}._', { REWARD_NOTE: REWARD_NOTE[row.optionalReward], part: applied.includes(row.id) ? t(' (già applicato al salvataggio)') : '' }) : ''
    return `- **${JOURNEY_GENERATION_LABELS[row.table]}** (${row.value === 100 ? '00' : row.value}${row.parentId ? t(', risultato aggiuntivo') : ''}): ${row.text}${reward}`
  })
  const status = draft.kind !== 'region' ? [] : draft.overrun ? ['', t('Regione completamente invasa dalla piaga d’ombra: attraversamento quasi impossibile, conseguenze stabilite dal GM.')] : draft.corrupted ? ['', t('Regione piagata dall’ombra: l’habitat ottenuto è corrotto.')] : []
  return [draft.kind === 'region' ? t('## Regione generata') : t('## Santuario generato'), '', ...lines, ...status].join('\n')
}

/** Salva il luogo e i soli premi facoltativi scelti, in un unico passo annullabile. */
export function applyJourneyGenerationCommand(expected: string, receipt: string, draft: JourneyGenerationDraft, save: JourneyGenerationSave): string | null {
  const stale = rollCommandProblem(expected)
  if (stale) return stale
  const { tables, source, problem } = currentTables()
  if (!tables) return problem ?? t('Tabelle del Cammino non disponibili.')
  const invalid = journeyGenerationProblem(draft, tables)
  if (invalid) return invalid
  if (receipt !== receiptOf(draft.kind, draft.doom2, source)) return t('Tabelle importate o Rovina cambiate dopo la preparazione: riavvia la generazione.')
  if (draft.pending.length) return t('Risolvi prima tutti i tiri in coda.')
  if (!save || save.confirmed !== true) return t('Conferma la bozza e i premi scelti prima di salvarla.')
  const name = typeof save.name === 'string' ? save.name.replace(/\s+/g, ' ').trim() : ''
  if (!name || name.length > 160) return t('Scrivi un nome per il luogo, al massimo 160 caratteri.')
  const ids = Array.isArray(save.optionalRewardIds) ? save.optionalRewardIds : []
  if (new Set(ids).size !== ids.length || ids.some((id) => !draft.results.some((row) => row.id === id && row.optionalReward))) return t('Premi facoltativi non validi per questa bozza.')
  const state = useStore.getState()
  const group = pcsInPlay(state.pcs, state.campaign).filter((pc) => !pc.dead)
  const rewards = draft.results.filter((row) => ids.includes(row.id))
  if (rewards.length && !group.length) return t('Nessun PG presente per i premi facoltativi.')
  const fearGain = rewards.filter((row) => row.optionalReward === 'fear-per-pc').length * group.length
  const hopeGain = rewards.filter((row) => row.optionalReward === 'hope-per-pc').length
  const location: CampaignLocation = { id: uid('loc'), name, markdown: locationMarkdown(draft, ids), notes: '', createdAt: Date.now() }
  const pcs = hopeGain ? state.pcs.map((pc) => group.some((g) => g.id === pc.id) ? { ...pc, hope: Math.min(hopeMax(pc), pc.hope + hopeGain) } : pc) : state.pcs
  const fear = Math.min(12, state.fear + fearGain)
  const parts = [t('{kind} «{name}» salvato nei Luoghi', { kind: draft.kind === 'region' ? t('Regione') : t('Santuario'), name })]
  if (fearGain) parts.push(t('il GM ottiene {fear} Paura', { fear: fear - state.fear }))
  if (hopeGain) parts.push(t('ogni PG presente ottiene {hopeGain} Speranza (entro il massimo)', { hopeGain }))
  withRestUndo(() => useStore.setState({
    campaign: { ...state.campaign, locations: [...(state.campaign.locations ?? []), location] },
    ...(pcs !== state.pcs ? { pcs } : {}),
    ...(fear !== state.fear ? { fear } : {}),
    log: [{ id: uid('log'), ts: Date.now(), kind: 'note' as const, text: `${parts.join('; ')}.` }, ...state.log].slice(0, LOG_LIMIT),
  }), useStore, ['locations'], t('Generazione del Cammino'))
  return null
}
