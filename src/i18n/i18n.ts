/**
 * Lingua dell'interfaccia. L'italiano è la lingua di partenza: i testi si scrivono in italiano dentro `t('…')` e il
 * dizionario inglese (`en.ts`) li traduce, con il testo italiano come chiave. Una voce mancante ricade sull'italiano;
 * il test `i18n.test.ts` le elenca e pretende che ogni `t('…')` del codice abbia la sua traduzione.
 *
 * La lingua è una scelta del dispositivo, come il tema: sta in localStorage, non nel backup della campagna. Si legge
 * una volta all'avvio; cambiarla ricarica la pagina, così seguono anche i testi calcolati fuori dai componenti.
 */
import { EN, type Translation } from './en.ts'

export type AppLang = 'it' | 'en'

export const APP_LANG_KEY = 'cuore-della-tavola:lingua'
/** Nome di ogni lingua scritto nella lingua stessa, per il selettore */
export const APP_LANG_NAMES: Record<AppLang, string> = { it: 'Italiano', en: 'English' }

export function readAppLang(): AppLang {
  try {
    return localStorage.getItem(APP_LANG_KEY) === 'en' ? 'en' : 'it'
  } catch {
    return 'it'
  }
}

let current: AppLang = readAppLang()

export const appLang = (): AppLang => current

/** Locale per `Intl`: date, numeri, ordinamenti */
export const appLocale = (): string => (current === 'en' ? 'en-US' : 'it-IT')

/** Salva la scelta; chi la chiama ricarica la pagina (vedi `switchAppLang`) */
export function saveAppLang(next: AppLang): void {
  try {
    if (next === 'it') localStorage.removeItem(APP_LANG_KEY)
    else localStorage.setItem(APP_LANG_KEY, next)
  } catch {
    // senza localStorage la scelta non sopravvive alla ricarica: resta l'italiano
  }
}

/** Cambio di lingua dall'interfaccia: tutto si ridisegna nella nuova lingua */
export function switchAppLang(next: AppLang): void {
  if (next === current) return
  saveAppLang(next)
  window.location.reload()
}

/** Solo per i test: cambia la lingua senza ricaricare */
export function setAppLangForTests(next: AppLang): void {
  current = next
}

/** Un valore assente (`undefined`, `null`) diventa testo vuoto, come in JSX */
type Vars = Record<string, string | number | null | undefined>

const fill = (text: string, vars?: Vars) => (vars ? text.replace(/\{(\w+)\}/g, (whole, key: string) => (Object.hasOwn(vars, key) ? String(vars[key] ?? '') : whole)) : text)

function lookup(italian: string): Translation | undefined {
  return current === 'en' && Object.hasOwn(EN, italian) ? EN[italian] : undefined
}

/** Testo dell'interfaccia: `t('Domanda {n} di {total}', { n, total })`. I segnaposto restano fuori dalla chiave */
export function t(italian: string, vars?: Vars): string {
  const entry = lookup(italian)
  return fill(typeof entry === 'string' ? entry : italian, vars)
}

/**
 * Due nomi uguali in una delle due lingue: un nome creato dall'app in italiano e lo stesso nome tradotto.
 * Serve ai dati salvati che le regole ritrovano per nome (tracciati, risorse): `sameText(tracker.name, 'Gettoni Avvizzimento')`.
 */
export function sameText(a: string, b: string): boolean {
  return a === b || EN[a] === b || EN[b] === a
}

/**
 * Plurale semplice: `tn(n, '{n} carta', '{n} carte')`. La chiave del dizionario è la forma plurale italiana e la voce
 * inglese ha `one` e `other`. `{n}` è sempre disponibile.
 */
export function tn(n: number, one: string, other: string, vars?: Vars): string {
  const entry = lookup(other)
  const all = { n, ...vars }
  if (entry && typeof entry === 'object') return fill(n === 1 ? entry.one : entry.other, all)
  return fill(n === 1 ? one : other, all)
}

/** Data nella lingua dell'app; `options` come `toLocaleDateString` */
export function formatDate(value: number | Date, options?: Intl.DateTimeFormatOptions): string {
  return new Date(value).toLocaleDateString(appLocale(), options)
}

export function formatDateTime(value: number | Date, options?: Intl.DateTimeFormatOptions): string {
  return new Date(value).toLocaleString(appLocale(), options)
}

export function formatTime(value: number | Date, options?: Intl.DateTimeFormatOptions): string {
  return new Date(value).toLocaleTimeString(appLocale(), options)
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return value.toLocaleString(appLocale(), options)
}
