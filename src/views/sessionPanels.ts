import { t } from '../i18n/i18n.ts'
export const PANEL_NAMES = {
  countdowns: t('Conti alla rovescia'),
  agenda: t('Prossima sessione'),
  fear: t('Guida alla Paura'),
  npcs: t('PNG e segreti'),
  suggestions: t('Suggerimenti per la scena'),
  campaign: t('Panoramica della campagna'),
} as const

export type SessionPanel = keyof typeof PANEL_NAMES
export interface SessionPanels {
  order: SessionPanel[]
  hidden: SessionPanel[]
}

export const PANEL_KEY = 'cuore-della-tavola:plancia'
export const DEFAULT_PANELS: SessionPanels = {
  order: ['countdowns', 'agenda', 'fear', 'npcs', 'suggestions', 'campaign'],
  hidden: [],
}
export const OPTIONAL_PANELS = new Set<SessionPanel>(['agenda', 'npcs', 'suggestions', 'campaign'])

function isPanel(value: unknown): value is SessionPanel {
  return typeof value === 'string' && Object.hasOwn(PANEL_NAMES, value)
}

export function readSessionPanels(): SessionPanels {
  try {
    const saved = JSON.parse(localStorage.getItem(PANEL_KEY) ?? 'null') as Record<string, unknown> | null
    if (!saved || typeof saved !== 'object') return DEFAULT_PANELS
    const order = Array.isArray(saved.order) ? saved.order.filter(isPanel) : []
    // Le preferenze precedenti salvavano due interruttori, senza ordine.
    const hidden = Array.isArray(saved.hidden) ? saved.hidden.filter(isPanel).filter((panel) => OPTIONAL_PANELS.has(panel))
      : (['suggestions', 'campaign'] as const).filter((panel) => saved[panel] === false)
    return { order: [...new Set([...order, ...DEFAULT_PANELS.order])], hidden: [...new Set(hidden)] }
  } catch { return DEFAULT_PANELS }
}
