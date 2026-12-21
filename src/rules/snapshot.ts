import type {
  CampaignTracker,
  CampaignAdventure,
  Condition,
  Countdown,
  LogEntry,
  PC,
  SessionSnapshot,
  SessionSnapshotCountdown,
  SessionSnapshotPc,
  SessionSnapshotTracker,
} from '../types.ts'
import { goldToHandfuls } from './equipment.ts'
import { currentSessionEvents } from './sessionLog.ts'
import { sessionStats } from './sessionStats.ts'
import { conditionsOf } from './effects.ts'
import { t } from '../i18n/i18n.ts'


/** Le note «Scena giocata: …» del registro, scritte con l'app in italiano o in inglese */
const PLAYED_PREFIXES = ['Scena giocata: ', t('Scena giocata: ')]
const playedPrefix = (text: string) => PLAYED_PREFIXES.find((prefix) => text.startsWith(prefix))

export interface SnapshotStateSource {
  fear: number
  pcs: PC[]
  countdowns: Countdown[]
  campaign: {
    trackers: CampaignTracker[]
    adventures?: CampaignAdventure[]
  }
  /** Diario: se c'è, lo snapshot porta anche le statistiche della sessione */
  log?: LogEntry[]
}

/** Legge i metadati delle avventure anche nelle istantanee con un solo riferimento. */
export function snapshotAdventures(snapshot: SessionSnapshot): NonNullable<SessionSnapshot['adventures']> {
  const legacy = snapshot.adventure
  if (snapshot.adventures || !legacy) return snapshot.adventures ?? []
  return [{
    adventureId: legacy.adventureId,
    title: legacy.title,
    status: 'active',
    currentSceneId: legacy.currentScene?.id ?? null,
    currentSceneTitle: legacy.currentScene?.title,
    playedSceneIds: legacy.playedScenes.map((scene) => scene.id),
    playedSceneTitles: Object.fromEntries(legacy.playedScenes.flatMap((scene) => scene.title ? [[scene.id, scene.title]] : [])),
  }]
}

/** Cattura un'istantanea congelata e disaccoppiata dallo stato attuale */
export function takeSnapshot(state: SnapshotStateSource, sceneTitles: Record<string, Record<string, string>> = {}): SessionSnapshot {
  return {
    takenAt: Date.now(),
    ...(state.campaign.adventures ? { adventures: state.campaign.adventures.map((a) => ({
      adventureId: a.adventureId, title: a.title, status: a.status,
      currentSceneId: a.currentSceneId, playedSceneIds: [...a.playedSceneIds],
      ...(a.currentSceneId && sceneTitles[a.adventureId]?.[a.currentSceneId] ? { currentSceneTitle: sceneTitles[a.adventureId][a.currentSceneId] } : {}),
      ...(sceneTitles[a.adventureId] ? { playedSceneTitles: Object.fromEntries(a.playedSceneIds.filter((id) => sceneTitles[a.adventureId][id]).map((id) => [id, sceneTitles[a.adventureId][id]])) } : {}),
    })) } : {}),
    ...(state.log ? { playedScenes: currentSessionEvents(state.log)
      .filter((e) => e.kind === 'note' && playedPrefix(e.text) !== undefined)
      .map((e) => e.text.slice(playedPrefix(e.text)!.length)) } : {}),
    fear: state.fear,
    pcs: state.pcs.map((pc): SessionSnapshotPc => ({
      id: pc.id,
      name: pc.name,
      level: pc.level,
      hpMarked: pc.hpMarked,
      hpMax: pc.hpMax,
      stressMarked: pc.stressMarked,
      stressMax: pc.stressMax,
      hope: pc.hope,
      conditions: conditionsOf(pc),
      dead: pc.dead,
      unconscious: pc.unconscious,
      gold: { ...pc.gold },
    })),
    countdowns: state.countdowns.map((c): SessionSnapshotCountdown => ({
      id: c.id,
      name: c.name,
      current: c.current,
      start: c.start,
    })),
    trackers: (state.campaign.trackers ?? []).map((t): SessionSnapshotTracker => ({
      id: t.id,
      name: t.name,
      value: t.value,
      pcValues: { ...t.pcValues },
    })),
    ...(state.log ? { stats: sessionStats(currentSessionEvents(state.log), state.pcs) } : {}),
  }
}

export interface PcDiff {
  id: string
  name: string
  status: 'added' | 'removed' | 'changed' | 'unchanged'
  levelDiff?: number
  hpDiff?: number
  stressDiff?: number
  hopeDiff?: number
  goldDiff?: number
  conditionsAdded?: Condition[]
  conditionsRemoved?: Condition[]
  deadChanged?: { from: boolean; to: boolean }
  unconsciousChanged?: { from: boolean; to: boolean }
}

export interface CountdownDiff {
  id: string
  name: string
  status: 'added' | 'removed' | 'changed' | 'unchanged'
  from?: number
  to?: number
}

export interface TrackerDiff {
  id: string
  name: string
  status: 'added' | 'removed' | 'changed' | 'unchanged'
  from?: number
  to?: number
}

export interface SnapshotDiff {
  hasPrev: boolean
  fearDiff?: { from: number; to: number }
  pcs: PcDiff[]
  countdowns: CountdownDiff[]
  trackers: TrackerDiff[]
}

/** Confronta due istantanee evidenziando variazioni di PG, Paura, tracciati e conti alla rovescia */
export function diffSnapshots(
  prev: SessionSnapshot | undefined,
  curr: SessionSnapshot,
): SnapshotDiff {
  if (!prev) {
    return {
      hasPrev: false,
      pcs: [],
      countdowns: [],
      trackers: [],
    }
  }

  const fearDiff =
    prev.fear !== curr.fear ? { from: prev.fear, to: curr.fear } : undefined

  // PG
  const prevPcsById = new Map(prev.pcs.map((p) => [p.id, p]))
  const currPcsById = new Map(curr.pcs.map((p) => [p.id, p]))

  const pcDiffs: PcDiff[] = []

  for (const c of curr.pcs) {
    const p = prevPcsById.get(c.id)
    if (!p) {
      pcDiffs.push({ id: c.id, name: c.name, status: 'added' })
      continue
    }

    const levelDiff = c.level - p.level
    const hpDiff = c.hpMarked - p.hpMarked
    const stressDiff = c.stressMarked - p.stressMarked
    const hopeDiff = c.hope - p.hope
    const goldDiff = goldToHandfuls(c.gold) - goldToHandfuls(p.gold)

    const conditionsAdded = c.conditions.filter((cond) => !p.conditions.includes(cond))
    const conditionsRemoved = p.conditions.filter((cond) => !c.conditions.includes(cond))

    const deadChanged = p.dead !== c.dead ? { from: p.dead, to: c.dead } : undefined
    const unconsciousChanged =
      p.unconscious !== c.unconscious ? { from: p.unconscious, to: c.unconscious } : undefined

    const isChanged =
      levelDiff !== 0 ||
      hpDiff !== 0 ||
      stressDiff !== 0 ||
      hopeDiff !== 0 ||
      goldDiff !== 0 ||
      conditionsAdded.length > 0 ||
      conditionsRemoved.length > 0 ||
      deadChanged !== undefined ||
      unconsciousChanged !== undefined

    pcDiffs.push({
      id: c.id,
      name: c.name,
      status: isChanged ? 'changed' : 'unchanged',
      levelDiff: levelDiff !== 0 ? levelDiff : undefined,
      hpDiff: hpDiff !== 0 ? hpDiff : undefined,
      stressDiff: stressDiff !== 0 ? stressDiff : undefined,
      hopeDiff: hopeDiff !== 0 ? hopeDiff : undefined,
      goldDiff: goldDiff !== 0 ? goldDiff : undefined,
      conditionsAdded: conditionsAdded.length ? conditionsAdded : undefined,
      conditionsRemoved: conditionsRemoved.length ? conditionsRemoved : undefined,
      deadChanged,
      unconsciousChanged,
    })
  }

  for (const p of prev.pcs) {
    if (!currPcsById.has(p.id)) {
      pcDiffs.push({ id: p.id, name: p.name, status: 'removed' })
    }
  }

  // Conti alla rovescia
  const prevCdsById = new Map(prev.countdowns.map((cd) => [cd.id, cd]))
  const currCdsById = new Map(curr.countdowns.map((cd) => [cd.id, cd]))
  const countdownDiffs: CountdownDiff[] = []

  for (const c of curr.countdowns) {
    const p = prevCdsById.get(c.id)
    if (!p) {
      countdownDiffs.push({ id: c.id, name: c.name, status: 'added' })
    } else if (p.current !== c.current) {
      countdownDiffs.push({
        id: c.id,
        name: c.name,
        status: 'changed',
        from: p.current,
        to: c.current,
      })
    } else {
      countdownDiffs.push({ id: c.id, name: c.name, status: 'unchanged' })
    }
  }

  for (const p of prev.countdowns) {
    if (!currCdsById.has(p.id)) {
      countdownDiffs.push({ id: p.id, name: p.name, status: 'removed' })
    }
  }

  // Tracciati
  const prevTrkById = new Map(prev.trackers.map((t) => [t.id, t]))
  const currTrkById = new Map(curr.trackers.map((t) => [t.id, t]))
  const trackerDiffs: TrackerDiff[] = []

  for (const c of curr.trackers) {
    const p = prevTrkById.get(c.id)
    if (!p) {
      trackerDiffs.push({ id: c.id, name: c.name, status: 'added' })
    } else if (p.value !== c.value) {
      trackerDiffs.push({
        id: c.id,
        name: c.name,
        status: 'changed',
        from: p.value,
        to: c.value,
      })
    } else {
      trackerDiffs.push({ id: c.id, name: c.name, status: 'unchanged' })
    }
  }

  for (const p of prev.trackers) {
    if (!currTrkById.has(p.id)) {
      trackerDiffs.push({ id: p.id, name: p.name, status: 'removed' })
    }
  }

  return {
    hasPrev: true,
    fearDiff,
    pcs: pcDiffs,
    countdowns: countdownDiffs,
    trackers: trackerDiffs,
  }
}
