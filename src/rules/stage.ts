import type { CombatStage, RangeBand } from '../types.ts'
import { RANGE_IT } from './constants.ts'

/**
 * Teatro della mente a zone in fila: stessa zona = Prossima (Mischia se ingaggiati),
 * una zona di distanza = Ravvicinata, due = Lontana, oltre = Remota.
 */
export function newStage(pcIds: string[], adversaryIds: string[], id: () => string): CombatStage {
  const zones = [
    { id: id(), name: 'Dove sono i PG', feature: '' },
    { id: id(), name: 'Nel mezzo', feature: '' },
    { id: id(), name: 'Dal lato nemico', feature: '' },
  ]
  return {
    zones,
    where: { ...Object.fromEntries(pcIds.map((p) => [p, zones[0].id])), ...Object.fromEntries(adversaryIds.map((a) => [a, zones[1].id])) },
    engaged: [],
    ranges: {},
    airborne: [],
  }
}

/** Chiave simmetrica: i due versi della coppia condividono la stessa distanza. */
export function rangeKey(a: string, b: string): string {
  return JSON.stringify([a, b].sort())
}

/** Le chiavi persistite possono provenire anche da un backup non valido. */
export function parseRangeKey(key: string): [string, string] | null {
  try {
    const pair: unknown = JSON.parse(key)
    return Array.isArray(pair) && pair.length === 2 && pair.every((id) => typeof id === 'string')
      ? [pair[0], pair[1]]
      : null
  } catch { return null }
}

function withoutRangesFor(stage: CombatStage, id: string): Record<string, RangeBand> {
  return Object.fromEntries(Object.entries(stage.ranges ?? {}).filter(([key]) => {
    try { return !(JSON.parse(key) as string[]).includes(id) } catch { return false }
  }))
}

/** Nuovi partecipanti nella zona di default, rimossi quelli spariti */
export function syncStage(stage: CombatStage, pcIds: string[], adversaryIds: string[]): CombatStage {
  const ids = new Set([...pcIds, ...adversaryIds])
  const first = stage.zones[0]?.id
  const mid = stage.zones[Math.min(1, stage.zones.length - 1)]?.id
  const where: Record<string, string> = {}
  for (const id of pcIds) where[id] = stage.where[id] && stage.zones.some((z) => z.id === stage.where[id]) ? stage.where[id] : first
  for (const id of adversaryIds) where[id] = stage.where[id] && stage.zones.some((z) => z.id === stage.where[id]) ? stage.where[id] : mid
  const ranges = Object.fromEntries(Object.entries(stage.ranges ?? {}).filter(([key]) => {
    try { return (JSON.parse(key) as string[]).every((id) => ids.has(id)) } catch { return false }
  }))
  return { ...stage, where, engaged: stage.engaged.filter(([a, b]) => ids.has(a) && ids.has(b)), ranges, airborne: (stage.airborne ?? []).filter((id) => adversaryIds.includes(id)) }
}

export function zoneIndex(stage: CombatStage, id: string): number {
  return stage.zones.findIndex((z) => z.id === stage.where[id])
}

export function isEngaged(stage: CombatStage, a: string, b: string): boolean {
  return stage.engaged.some(([x, y]) => (x === a && y === b) || (x === b && y === a))
}

export function distanceBetween(stage: CombatStage, a: string, b: string): RangeBand {
  if (isEngaged(stage, a, b)) return 'Melee'
  const assigned = stage.ranges?.[rangeKey(a, b)]
  if (assigned) return assigned
  const gap = Math.abs(zoneIndex(stage, a) - zoneIndex(stage, b))
  return gap === 0 ? 'Very Close' : gap === 1 ? 'Close' : gap === 2 ? 'Far' : 'Very Far'
}

/** Spostarsi rompe gli ingaggi */
export function moveTo(stage: CombatStage, id: string, zoneId: string): CombatStage {
  if (stage.where[id] === zoneId) return stage
  return { ...stage, where: { ...stage.where, [id]: zoneId }, engaged: stage.engaged.filter(([a, b]) => a !== id && b !== id), ranges: withoutRangesFor(stage, id) }
}

/** Ingaggiare porta chi ingaggia nella zona del bersaglio; di nuovo per sganciarsi */
export function toggleEngaged(stage: CombatStage, a: string, b: string): CombatStage {
  if (a === b) return stage
  if (isEngaged(stage, a, b)) return { ...stage, engaged: stage.engaged.filter(([x, y]) => !((x === a && y === b) || (x === b && y === a))) }
  const zone = stage.where[b]
  const where = { ...stage.where, [a]: zone }
  // restano solo gli ingaggi di chi si sposta con qualcuno già nella nuova zona
  const engaged = stage.engaged.filter(([x, y]) => (x !== a && y !== a) || where[x === a ? y : x] === zone)
  return { ...stage, where, engaged: [...engaged, [a, b]], ranges: withoutRangesFor(stage, a) }
}

/** null = torna alla distanza ricavata dalle zone. Mischia = ingaggio esplicito. */
export function setDistance(stage: CombatStage, a: string, b: string, range: RangeBand | null): CombatStage {
  if (a === b || !stage.where[a] || !stage.where[b]) return stage
  if (range === 'Melee') return isEngaged(stage, a, b) ? stage : toggleEngaged(stage, a, b)
  const key = rangeKey(a, b)
  const ranges = { ...stage.ranges }
  delete ranges[key]
  if (range) ranges[key] = range
  return { ...stage, ranges, engaged: stage.engaged.filter(([x, y]) => rangeKey(x, y) !== key) }
}

export function toggleAirborne(stage: CombatStage, id: string): CombatStage {
  const airborne = stage.airborne ?? []
  return { ...stage, airborne: airborne.includes(id) ? airborne.filter((x) => x !== id) : [...airborne, id] }
}

export function addZone(stage: CombatStage, id: string, name = 'Nuova zona'): CombatStage {
  return { ...stage, zones: [...stage.zones, { id, name, feature: '' }] }
}

export function removeZone(stage: CombatStage, zoneId: string): CombatStage {
  if (stage.zones.length <= 1 || Object.values(stage.where).includes(zoneId)) return stage
  return { ...stage, zones: stage.zones.filter((z) => z.id !== zoneId) }
}

/** Riepilogo "chi è dove" da leggere al tavolo */
export function stageSummary(stage: CombatStage, nameOf: (id: string) => string): string[] {
  const lines: string[] = []
  stage.zones.forEach((z, i) => {
    const here = Object.keys(stage.where).filter((id) => stage.where[id] === z.id)
    if (here.length === 0 && !z.feature) return
    const pairs = stage.engaged.filter(([a]) => stage.where[a] === z.id).map(([a, b]) => `${nameOf(a)} in mischia con ${nameOf(b)}`)
    const dist = i === 0 ? '' : ` (${RANGE_IT[i === 1 ? 'Close' : i === 2 ? 'Far' : 'Very Far']} dalla prima zona)`
    lines.push(`${z.name}${dist}${z.feature ? ` — ${z.feature}` : ''}: ${here.length ? here.map((id) => `${nameOf(id)}${stage.airborne?.includes(id) ? ' (in volo)' : ''}`).join(', ') : 'nessuno'}${pairs.length ? `. ${pairs.join('; ')}` : ''}.`)
  })
  for (const [key, range] of Object.entries(stage.ranges ?? {})) {
    const pair = parseRangeKey(key)
    if (pair && stage.where[pair[0]] && stage.where[pair[1]]) lines.push(`${nameOf(pair[0])} ↔ ${nameOf(pair[1])}: ${RANGE_IT[range]} (assegnata).`)
  }
  return lines
}
