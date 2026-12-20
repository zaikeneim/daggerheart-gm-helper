import type { Combat } from '../types.ts'
import { t } from '../i18n/i18n.ts'

/** Gruppo esplicito dello scontro; nessuna interpretazione dei nomi o del testo importato. */
export interface ColossusCombat {
  id: string
  name: string
  segmentIds: string[]
  major: number
  severe: number
  stress: number
  stressMarked: number
  brokenIds: string[]
  fatalIds: string[]
  cohesion: Record<string, string[]>
  positions?: Record<string, string>
  adjacency?: Record<string, string[]>
  unclimbableIds?: string[]
  /** Gambe o zampe che innescano il Collasso con un solo PF residuo ciascuna. */
  legIds?: string[]
  collapsed?: boolean
  /** Eccezione esplicita per i colossi con soglie differenti per segmento. */
  ownThresholds?: boolean
}

export function colossusProblem(combat: Combat, group: ColossusCombat): string | null {
  if (!group || typeof group.id !== 'string' || !group.id || typeof group.name !== 'string' || !group.name.trim()) return t('Dai un nome al colosso.')
  if (Array.isArray(combat.colossi) && combat.colossi.filter((g) => g?.id === group.id).length > 1) return t('Identificatore del colosso duplicato: rimuovi il legame e configurane uno distinto.')
  if (!Array.isArray(group.segmentIds) || group.segmentIds.length < 2 || group.segmentIds.length > 30 || new Set(group.segmentIds).size !== group.segmentIds.length) return t('Scegli da 2 a 30 segmenti distinti.')
  if (group.segmentIds.some((id) => { const a = combat.adversaries.find((a) => a.id === id); return !a || a.template.type === 'Minion' || !Number.isSafeInteger(a.template.hp) || a.template.hp < 1 || !Number.isSafeInteger(a.hpMarked) || a.hpMarked < 0 || a.hpMarked > a.template.hp })) return t('Ogni segmento richiede una scheda con PF propri validi, diversa da un gregario.')
  if (![group.major, group.severe, group.stress, group.stressMarked].every(Number.isSafeInteger) || group.major < 1 || group.severe < group.major || group.stress < 0 || group.stress > 100 || group.stressMarked < 0 || group.stressMarked > group.stress) return t('Soglie o Stress del colosso non validi.')
  if (!Array.isArray(group.brokenIds) || !Array.isArray(group.fatalIds) || !group.cohesion || typeof group.cohesion !== 'object' || Array.isArray(group.cohesion)) return t('Configurazione dei segmenti non valida.')
  const lists = [group.brokenIds, group.fatalIds, ...Object.values(group.cohesion)]
  if (lists.some((ids) => !Array.isArray(ids) || new Set(ids).size !== ids.length || ids.some((id) => !group.segmentIds.includes(id))) || Object.values(group.cohesion).some((ids) => ids.length < 2)) return t('Fatale, Spezzato e Coesione devono riferirsi ai segmenti scelti; ogni Coesione richiede almeno due segmenti.')
  if ([group.collapsed, group.ownThresholds].some((v) => v !== undefined && typeof v !== 'boolean')) return t('Scelta delle soglie o del crollo non valida.')
  if (group.ownThresholds && group.segmentIds.some((id) => { const t = combat.adversaries.find((a) => a.id === id)!.template; return t.major === null || t.severe === null || !Number.isSafeInteger(t.major) || !Number.isSafeInteger(t.severe) || t.major < 1 || t.severe < t.major })) return t('Soglie proprie dei segmenti non valide.')
  if (group.positions !== undefined && (!group.positions || typeof group.positions !== 'object' || Array.isArray(group.positions) || Object.entries(group.positions).some(([pcId, id]) => !pcId || !group.segmentIds.includes(id)))) return t('Posizioni del colosso non valide.')
  if (group.legIds !== undefined && (!Array.isArray(group.legIds) || new Set(group.legIds).size !== group.legIds.length || group.legIds.some((id) => !group.segmentIds.includes(id)))) return t('Gambe o zampe del Collasso non valide.')
  if (group.unclimbableIds !== undefined && (!Array.isArray(group.unclimbableIds) || new Set(group.unclimbableIds).size !== group.unclimbableIds.length || group.unclimbableIds.some((id) => !group.segmentIds.includes(id)))) return t('Segmenti non scalabili non validi.')
  if (group.adjacency !== undefined && (!group.adjacency || typeof group.adjacency !== 'object' || Array.isArray(group.adjacency) || Object.entries(group.adjacency).some(([id, ids]) => !group.segmentIds.includes(id) || !Array.isArray(ids) || new Set(ids).size !== ids.length || ids.some((other) => other === id || !group.segmentIds.includes(other) || !Array.isArray(group.adjacency?.[other]) || !group.adjacency[other].includes(id))))) return t('Adiacenze non valide: collega segmenti distinti in entrambe le direzioni.')
  const others = Array.isArray(combat.colossi) ? combat.colossi.filter((g) => g?.id !== group.id) : []
  if (others.some((g) => Array.isArray(g?.segmentIds) && g.segmentIds.some((id) => group.segmentIds.includes(id)))) return t('Un segmento appartiene già a un altro colosso.')
  if (others.some((g) => g?.positions && Object.keys(group.positions ?? {}).some((id) => Object.hasOwn(g.positions!, id)))) return t('Un PG non può occupare due colossi contemporaneamente.')
  return null
}

export function colossusOf(combat: Combat, id: string): ColossusCombat | undefined {
  return Array.isArray(combat.colossi) ? combat.colossi.find((g) => Array.isArray(g?.segmentIds) && g.segmentIds.includes(id) && !colossusProblem(combat, g)) : undefined
}

export function colossusDefeated(combat: Combat, group: ColossusCombat): boolean {
  const destroyed = (id: string) => { const a = combat.adversaries.find((a) => a.id === id); return !!a && a.hpMarked >= a.template.hp }
  return group.segmentIds.every(destroyed) || group.fatalIds.some(destroyed) || Object.values(group.cohesion).some((ids) => ids.length >= 2 && ids.every(destroyed))
}

/** Mantiene i segmenti coerenti nella stessa pubblicazione dello store, anche dai risolutori del danno. */
export function reconcileColossi(before: Combat | null | undefined, after: Combat): Combat {
  if (!Array.isArray(after.colossi) || !after.colossi.length) return after
  let adversaries = after.adversaries
  let changed = false
  const colossi = after.colossi.map((group) => {
    if (colossusProblem(after, group)) return group
    const oldGroup = before?.id === after.id && Array.isArray(before.colossi) ? before.colossi.find((g) => g.id === group.id) : undefined
    let stressMarked = group.stressMarked
    if (oldGroup && oldGroup.stressMarked === group.stressMarked) {
      stressMarked += group.segmentIds.reduce((n, id) => {
        const old = before!.adversaries.find((a) => a.id === id), next = after.adversaries.find((a) => a.id === id)!
        return n + (old ? next.stressMarked - old.stressMarked : 0)
      }, 0)
    }
    stressMarked = Math.max(0, Math.min(group.stress, stressMarked))
    const nextGroup = stressMarked === group.stressMarked ? group : { ...group, stressMarked }
    adversaries = adversaries.map((a) => {
      if (!group.segmentIds.includes(a.id)) return a
      const old = before?.adversaries.find((x) => x.id === a.id)
      const explicitlyDefeated = !!oldGroup && a.defeated && old?.defeated === false
      const hpMarked = explicitlyDefeated ? a.template.hp : a.hpMarked
      const major = group.ownThresholds ? a.template.major : group.major, severe = group.ownThresholds ? a.template.severe : group.severe
      if (hpMarked === a.hpMarked && a.stressMarked === stressMarked && a.template.major === major && a.template.severe === severe && a.template.stress === group.stress) return a
      changed = true
      return { ...a, hpMarked, stressMarked, template: { ...a.template, major, severe, stress: group.stress } }
    })
    const defeated = colossusDefeated({ ...after, adversaries }, nextGroup)
    adversaries = adversaries.map((a) => {
      if (!group.segmentIds.includes(a.id)) return a
      const down = defeated || a.hpMarked >= a.template.hp
      if (a.defeated === down) return a
      changed = true
      return { ...a, defeated: down, ...(down ? { activationOpen: false } : {}) }
    })
    if (nextGroup !== group) changed = true
    return nextGroup
  })
  return changed ? { ...after, adversaries, colossi } : after
}
