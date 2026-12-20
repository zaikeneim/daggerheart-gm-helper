import type { Gold } from '../types.ts'
import { t } from '../i18n/i18n.ts'

export interface GoldStoragePc { gold: Gold; storedGold?: Gold }
export interface GoldTransferRequest {
  direction: 'deposit' | 'withdraw'
  amount: number
  unit: 'coins' | 'handfuls' | 'bags' | 'chests'
  confirmed: boolean
}

const COINS = { coins: 1, handfuls: 10, bags: 100, chests: 1000 } as const
const UNIT_NAMES = { coins: 'monete', handfuls: 'manciate', bags: 'sacchi', chests: 'forzieri' } as const

function readGold(value: unknown, absentAllowed = false): number | null {
  if (value === undefined && absentAllowed) return 0
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const gold = value as Gold
  let total = 0
  for (const unit of ['chests', 'bags', 'handfuls', 'coins'] as const) {
    const amount = unit === 'coins' && gold.coins === undefined ? 0 : gold[unit]
    if (!Number.isSafeInteger(amount) || amount! < 0) return null
    const coins = amount! * COINS[unit]
    if (!Number.isSafeInteger(coins) || !Number.isSafeInteger(total + coins)) return null
    total += coins
  }
  return total
}

function balances(pc: GoldStoragePc): { carried?: number; stored?: number; problem?: string } {
  if (!pc || typeof pc !== 'object' || Array.isArray(pc)) return { problem: t('Scheda non valida: verifica l’oro prima del trasferimento.') }
  const carried = readGold(pc.gold), stored = readGold(pc.storedGold, true)
  if (carried === null) return { problem: t('Oro trasportato non valido: servono quantità intere, non negative e rappresentabili.') }
  if (stored === null) return { problem: t('Oro custodito non valido: servono quantità intere, non negative e rappresentabili.') }
  if (!Number.isSafeInteger(carried + stored)) return { problem: t('Il totale dell’oro supera la precisione disponibile: correggi le giacenze prima del trasferimento.') }
  return { carried, stored }
}

/** Controlla anche il deposito assente nei salvataggi precedenti, che vale zero. */
export function goldStorageProblem(pc: GoldStoragePc): string | null {
  return balances(pc).problem ?? null
}

/** Dati invalidi non autorizzano altro carico: il chiamante mostra prima goldStorageProblem. */
export function goldStorageNeedsDeposit(pc: GoldStoragePc): boolean {
  const value = balances(pc)
  return !!value.problem || value.carried! > COINS.chests
}

function normalizedGold(total: number): Gold {
  return { chests: Math.floor(total / COINS.chests), bags: Math.floor(total % COINS.chests / COINS.bags), handfuls: Math.floor(total % COINS.bags / COINS.handfuls), coins: total % COINS.handfuls }
}

/** Sposta soltanto oro già posseduto; il limite testuale riguarda il carico precedente. */
export function resolveGoldTransfer<T extends GoldStoragePc>(pc: T, request: GoldTransferRequest): { pc?: T & { storedGold: Gold }; note?: string; problem?: string } {
  const value = balances(pc)
  if (value.problem) return { problem: value.problem }
  if (!request || request.confirmed !== true) return { problem: t('Conferma il trasferimento e il luogo in cui custodisci o recuperi l’oro.') }
  if (!['deposit', 'withdraw'].includes(request.direction) || !Object.hasOwn(COINS, request.unit) || !Number.isSafeInteger(request.amount) || request.amount <= 0) return { problem: t('Scegli deposito o prelievo e una quantità intera positiva in un’unità valida.') }
  const amount = request.amount * COINS[request.unit]
  if (!Number.isSafeInteger(amount)) return { problem: t('La quantità supera la precisione disponibile: usa un importo rappresentabile.') }
  const carried = value.carried!, stored = value.stored!
  if (request.direction === 'withdraw' && carried > COINS.chests) return { problem: t('Trasporti già più di un forziere: devi custodire l’oro prima di caricarne altro.') }
  if (amount > (request.direction === 'deposit' ? carried : stored)) return { problem: request.direction === 'deposit' ? t('Oro trasportato insufficiente per questo deposito.') : t('Oro custodito insufficiente per questo prelievo.') }
  const nextCarried = carried + (request.direction === 'deposit' ? -amount : amount), nextStored = stored + (request.direction === 'deposit' ? amount : -amount)
  if (![nextCarried, nextStored].every((n) => Number.isSafeInteger(n) && n >= 0) || nextCarried + nextStored !== carried + stored) return { problem: t('Il trasferimento non conserva l’oro in modo esatto: verifica gli importi.') }
  return { pc: { ...pc, gold: normalizedGold(nextCarried), storedGold: normalizedGold(nextStored) }, note: t('{direction}: {amount} {UNIT_NAMES}; trasportate {nextCarried} monete, custodite {nextStored} monete.{nextCarried2}', { direction: request.direction === 'deposit' ? t('Deposito') : t('Prelievo'), amount: request.amount, UNIT_NAMES: UNIT_NAMES[request.unit], nextCarried, nextStored, nextCarried2: nextCarried > COINS.chests ? t(' Custodisci l’oro prima di caricarne altro.') : '' }) }
}
