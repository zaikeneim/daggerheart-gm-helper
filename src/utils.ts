import type { AdversaryTemplate, Weapon } from './types.ts'
import { appLang, appLocale, t } from './i18n/i18n.ts'

export function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)]
}

export function timeLabel(ts: number): string {
  return new Date(ts).toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit' })
}

export function dateLabel(ts: number): string {
  return new Date(ts).toLocaleDateString(appLocale(), { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function dateTimeLabel(ts: number): string {
  return `${dateLabel(ts)} ${timeLabel(ts)}`
}

export function msToTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')

  if (hours > 0) {
    const hh = String(hours).padStart(2, '0')
    return `${hh}:${mm}:${ss}`
  }
  return `${mm}:${ss}`
}

export function signed(n: number): string {
  return n >= 0 ? `+${n}` : `−${Math.abs(n)}`
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function downloadText(filename: string, text: string, type = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function thresholdsLabel(major: number | null, severe: number | null): string {
  if (major === null && severe === null) return '—'
  return `${major ?? '—'} / ${severe ?? '—'}`
}

export function attackLabel(a: AdversaryTemplate): string {
  return a.atkDice ? `+${a.atkDice}${a.atk ? signed(a.atk) : ''}` : signed(a.atk)
}

const TRAIT_IT: Record<string, string> = {
  agility: 'Agilità',
  strength: 'Forza',
  finesse: 'Astuzia',
  instinct: 'Istinto',
  presence: 'Presenza',
  knowledge: 'Conoscenza',
  spellcast: 'Incantatore',
}

const RANGE_LABEL: Record<string, string> = {
  melee: 'Mischia',
  'very close': 'Prossima',
  close: 'Ravvicinata',
  far: 'Lontana',
  'very far': 'Remota',
}

/** Nome inglese con le maiuscole del manuale, per l'app in inglese */
const titleCase = (key: string) => key.replace(/\b\p{L}/gu, (c) => c.toUpperCase())

export function traitLabel(en: string): string {
  const key = en.toLowerCase()
  return TRAIT_IT[key] ? (appLang() === 'en' ? titleCase(key) : TRAIT_IT[key]) : en
}

export function rangeLabel(en: string): string {
  const key = en.toLowerCase()
  return RANGE_LABEL[key] ? (appLang() === 'en' ? titleCase(key) : RANGE_LABEL[key]) : en
}

export function damageTypeLabel(type: string): string {
  return appLang() === 'en' ? type : type.replace('phy', 'fis')
}

/** "Agilità · Mischia · 2d8+3 fis · una mano" (con la Competenza se indicata) */
export function weaponSummary(w: Weapon, proficiency?: number): string {
  const dice = proficiency ? w.damage.replace(/^(\d*)d/, `${proficiency}d`) : w.damage
  return `${traitLabel(w.trait)} · ${rangeLabel(w.range)} · ${dice} ${damageTypeLabel(w.damageType)} · ${w.burden === 2 ? t('due mani') : t('una mano')}`
}

/** Apre (o riporta in primo piano) la finestra per i giocatori */
export function openPlayerWindow(): void {
  window.open(`${window.location.pathname}?schermo=giocatori`, 'daggerheart-giocatori', 'popup,width=1280,height=800')
}
