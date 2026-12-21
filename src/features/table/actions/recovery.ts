import type { SavedResolution, TableAction } from './types.ts'

export const TABLE_RECOVERY_KEY = 'cuore-della-tavola:table-action'
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string' && value.length <= 1000
const optionalText = (value: unknown) => value === undefined || text(value)

function validAction(value: unknown): value is TableAction {
  if (!record(value) || !text(value.id) || !text(value.campaignId) || !optionalText(value.combatId) || !record(value.intent)) return false
  const intent = value.intent
  if (intent.kind === 'free-roll') return true
  if (intent.kind === 'player-request') return optionalText(intent.pcId) && optionalText(intent.requestId)
  if (intent.kind === 'environment-action') return text(intent.environmentId) && Number.isSafeInteger(intent.featureIndex) && Number(intent.featureIndex) >= 0
  if (intent.kind === 'pc-abilities') return text(intent.actorId) && optionalText(intent.cardId)
  if (intent.kind === 'enemy-attack' || intent.kind === 'enemy-feature') return text(intent.actorId) && (intent.kind === 'enemy-attack' && intent.featureIndex === undefined || Number.isSafeInteger(intent.featureIndex) && Number(intent.featureIndex) >= 0)
  if (intent.kind !== 'pc-roll' || !record(intent.preset)) return false
  const preset = intent.preset
  return text(preset.pcId) && ['attack', 'action', 'reaction', 'spell'].includes(String(preset.kind)) && optionalText(preset.targetId) && optionalText(preset.requestId) && (preset.weaponSlot === undefined || ['primary', 'secondary', 'beastform', 'companion', 'brawler', 'spirit'].includes(String(preset.weaponSlot)))
}

function validReceipt(value: unknown): value is SavedResolution {
  if (!record(value)) return false
  if (!['pc-roll', 'enemy-roll', 'free-roll', 'reported-roll', 'effect', 'environment-effect'].includes(String(value.resolutionKind))) return false
  if (value.resolutionKind === 'environment-effect' && (value.applied !== true || value.hit !== false || value.special !== false || value.damage !== undefined || value.enemyTargets !== undefined)) return false
  if (value.enemyTargets !== undefined && (!Array.isArray(value.enemyTargets) || value.enemyTargets.length > 100 || value.enemyTargets.some((target: unknown) => !record(target) || !text(target.id) || !text(target.name) || typeof target.hit !== 'boolean' || !Number.isSafeInteger(target.evasion)))) return false
  return text(value.eventId) && text(value.campaignId) && optionalText(value.combatId) && optionalText(value.actorId) && optionalText(value.targetId) && Number.isSafeInteger(value.total) && text(value.outcome) && optionalText(value.formula) && optionalText(value.damageType) && (value.damage === undefined || Number.isSafeInteger(value.damage) && Number(value.damage) >= 0) && ['melee', 'hit', 'special', 'applied'].every((key) => typeof value[key] === 'boolean')
}

export function readTableRecovery(): { action: TableAction; receipt: SavedResolution | null } | null {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(TABLE_RECOVERY_KEY) ?? 'null')
    if (!record(raw) || raw.version !== 1 || !validAction(raw.action) || raw.receipt !== null && !validReceipt(raw.receipt)) return null
    if (raw.receipt && (raw.receipt.campaignId !== raw.action.campaignId || raw.receipt.combatId !== raw.action.combatId)) return null
    return { action: raw.action, receipt: raw.receipt }
  } catch { return null }
}

export function writeTableRecovery(action: TableAction | null, receipt: SavedResolution | null): boolean {
  try {
    if (action) sessionStorage.setItem(TABLE_RECOVERY_KEY, JSON.stringify({ version: 1, action, receipt }))
    else sessionStorage.removeItem(TABLE_RECOVERY_KEY)
    return true
  } catch { return false }
}
