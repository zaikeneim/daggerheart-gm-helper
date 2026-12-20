/**
 * Tema dell'app: segue il sistema oppure una palette esplicita. È una scelta del dispositivo, non della
 * campagna, quindi sta in localStorage. Lo schermo giocatori resta scuro (non chiama initTheme).
 */

export const THEME_LABELS = {
  system: 'Come il sistema',
  dark: 'Midnight',
  light: 'Scriptorium',
  witherwild: 'Witherwild',
  contrast: 'High Contrast',
} as const

export type ThemeChoice = keyof typeof THEME_LABELS

export const THEME_KEY = 'cuore-della-tavola:tema'

export function readTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v && Object.hasOwn(THEME_LABELS, v) ? v as ThemeChoice : 'system'
  } catch {
    return 'system'
  }
}

const systemLight = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches

export function resolveTheme(choice: ThemeChoice, prefersLight: boolean): Exclude<ThemeChoice, 'system'> {
  return choice === 'system' ? (prefersLight ? 'light' : 'dark') : choice
}

function apply(choice: ThemeChoice) {
  document.documentElement.dataset.theme = resolveTheme(choice, systemLight())
}

export function setTheme(choice: ThemeChoice): void {
  try {
    if (choice === 'system') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, choice)
  } catch {
    // senza localStorage il tema vale solo per questa visita
  }
  apply(choice)
}

/** All'avvio, prima del primo disegno: niente lampo del tema sbagliato; segue i cambi del sistema */
export function initTheme(): void {
  apply(readTheme())
  if (typeof window.matchMedia !== 'function') return
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (readTheme() === 'system') apply('system')
  })
}
