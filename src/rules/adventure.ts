import type { Adventure, AdventureEntry, AdventureLibraryEntry, AdventureRule, AdventureScene, AdversaryTemplate, Campaign, CampaignAdventure, CampaignLocation, CampaignNpc, CampaignTracker, EncounterPlan, EnvironmentTemplate, Faction, Tier } from '../types.ts'
import { nameKey } from './compendiumMatch.ts'
import { newLocation } from './locations.ts'
import { newNpc } from './npcs.ts'
import { t, tn } from '../i18n/i18n.ts'

/** Avventure della campagna; i dati salvati prima di questa funzione non hanno il campo */
export function campaignAdventures(campaign: Campaign): CampaignAdventure[] {
  return campaign.adventures ?? []
}

export function activeAdventure(campaign: Campaign): CampaignAdventure | null {
  return campaignAdventures(campaign).find((a) => a.status === 'active') ?? null
}

/** Scene in ordine di gioco, con la parte a cui appartengono */
export function sceneList(adventure: Adventure): { scene: AdventureScene; partTitle: string; index: number }[] {
  let index = 0
  return adventure.parts.flatMap((p) => p.scenes.map((scene) => ({ scene, partTitle: p.title, index: index++ })))
}

export function findScene(adventure: Adventure, sceneId: string | null): { scene: AdventureScene; partTitle: string; index: number } | null {
  if (!sceneId) return null
  return sceneList(adventure).find((s) => s.scene.id === sceneId) ?? null
}

/** Scena successiva (+1) o precedente (−1); null ai bordi */
export function neighbourScene(adventure: Adventure, sceneId: string | null, step: 1 | -1): AdventureScene | null {
  const list = sceneList(adventure)
  if (list.length === 0) return null
  if (!sceneId) return step === 1 ? list[0].scene : null
  const i = list.findIndex((s) => s.scene.id === sceneId)
  return list[i + step]?.scene ?? null
}

export function sceneCount(adventure: Adventure): number {
  return adventure.parts.reduce((n, p) => n + p.scenes.length, 0)
}

/** Strumenti di campagna proposti dalle regole dell'avventura (il GM sceglie quali creare) */
export function toolFromRule(rule: AdventureRule, adventureTitle: string): { tracker?: Omit<CampaignTracker, 'id'>; factionNote?: string } | null {
  const s = rule.suggestion
  if (!s) return null
  if (s.kind === 'tracker') {
    return {
      tracker: {
        name: rule.title.replace(/\s*[—–-]\s*(homebrew|traccia|tracciato|track)\b.*$/i, '').trim() || rule.title,
        perPc: s.perPc,
        value: s.min,
        pcValues: {},
        min: s.min,
        max: s.max,
        sessionReset: 'none',
        note: t('Dall’avventura «{adventureTitle}»', { adventureTitle }),
      },
    }
  }
  return { factionNote: t('Posizioni: {v}', { v: s.states.join(' / ') }) }
}

export function newCampaignAdventure(adventure: Adventure, opts: { active: boolean; adversaryIds: string[]; environmentIds: string[] }): CampaignAdventure {
  return {
    adventureId: adventure.id,
    title: adventure.title,
    status: opts.active ? 'active' : 'planned',
    currentSceneId: opts.active ? (sceneList(adventure)[0]?.scene.id ?? null) : null,
    playedSceneIds: [],
    sceneNotes: {},
    adversaryIds: opts.adversaryIds,
    environmentIds: opts.environmentIds,
    shareable: adventure.shareable,
  }
}

/** Titolo per lo schermo giocatori, senza la numerazione ("Scena 2. Il faro" → "Il faro") */
export function publicSceneTitle(title: string): string {
  return title.replace(/^(?:scena|scene)\s+\d+[a-z]?[.:)]\s*/i, '').trim() || title
}

/** Scene con uno scontro preparato, con la parte a cui appartengono */
export function preparedEncounters(adventure: Adventure): { scene: AdventureScene; partTitle: string }[] {
  return sceneList(adventure)
    .filter((s) => s.scene.encounter && s.scene.encounter.entries.length > 0)
    .map(({ scene, partTitle }) => ({ scene, partTitle }))
}

/**
 * Piani di scontro per il pianificatore, uno per scena con scontro preparato.
 * I Seguaci (Minion) sono a gruppi: si lascia il numero del testo.
 */
export function encounterPlansFor(
  adventure: Adventure,
  adversaries: AdversaryTemplate[],
  opts: { pcCount: number; tier: Tier; makeId: () => string },
): EncounterPlan[] {
  return preparedEncounters(adventure).map(({ scene, partTitle }) => {
    const entries = scene.encounter!.entries.filter((e) => adversaries.some((a) => a.id === e.adversaryId))
    return {
      id: opts.makeId(),
      name: `${publicSceneTitle(scene.title)} — ${adventure.title}`,
      pcCount: opts.pcCount,
      partyTier: opts.tier,
      adjustments: [],
      entries: entries.map((e) => ({ templateId: e.adversaryId, count: e.count })),
      environmentId: scene.encounter!.environmentId,
      notes: t('Dall’avventura «{title}», {partTitle}: {title2}.', { title: adventure.title, partTitle, title2: scene.title }),
    }
  })
}

export interface AdventureBestiary {
  adversaries: AdversaryTemplate[]
  environments: EnvironmentTemplate[]
}

/**
 * Schede dell'avventura: quelle del bestiario (con le correzioni del GM) e, per quelle
 * che non ci sono più, la copia salvata nel documento all'importazione
 */
export function bestiaryFor(adventure: Adventure, library: AdventureBestiary): AdventureBestiary {
  const scenes = sceneList(adventure).map((entry) => entry.scene)
  const adversaryIds = [...new Set([...adventure.adversaryIds, ...scenes.flatMap((s) => [...s.adversaryIds, ...(s.encounter?.entries.map((e) => e.adversaryId) ?? [])])])]
  const environmentIds = [...new Set([...adventure.environmentIds, ...scenes.flatMap((s) => [s.environmentId, s.encounter?.environmentId].filter((id): id is string => !!id))])]
  const pick = <T extends { id: string }>(ids: string[], have: T[], saved: T[] = []) =>
    ids.map((id) => have.find((t) => t.id === id) ?? saved.find((t) => t.id === id)).filter((t) => t !== undefined)
  return {
    adversaries: pick(adversaryIds, library.adversaries, adventure.bestiary?.adversaries),
    environments: pick(environmentIds, library.environments, adventure.bestiary?.environments),
  }
}

export interface AttachOptions {
  active: boolean
  /** Regole da cui creare un tracciato di campagna */
  trackerRuleIds: string[]
  prepareEncounters: boolean
  createFactions: boolean
  /** PG al tavolo, compresi i pregenerati scelti (0 = quanti ne indica l'avventura) */
  pcCount: number
  /** Nomi delle fazioni già nella campagna: non si creano doppioni */
  existingFactions: string[]
  /** PNG e luoghi dell'avventura nei PNG importanti e nei Luoghi della campagna (assente = no) */
  castAndPlaces?: boolean
  /** Nomi di PNG e luoghi già nella campagna: non si creano doppioni */
  existingNpcs?: string[]
  existingLocations?: string[]
  /** Scontri già preparati (es. l'avventura era già stata nella campagna): si riusano quelli con lo stesso nome */
  existingEncounters?: Pick<EncounterPlan, 'id' | 'name'>[]
  makeId: (prefix: string) => string
}

export interface AttachPlan {
  link: CampaignAdventure
  adversaries: AdversaryTemplate[]
  environments: EnvironmentTemplate[]
  trackers: Omit<CampaignTracker, 'id'>[]
  encounters: EncounterPlan[]
  factions: Faction[]
  npcs: CampaignNpc[]
  locations: CampaignLocation[]
}

/** «3 PNG e 4 luoghi» */
export function castPlacesLabel(npcs: number, places: number): string {
  return [npcs && t('{npcs} PNG', { npcs }), places && tn(places, '{n} luogo', '{n} luoghi')].filter(Boolean).join(t(' e '))
}

/** PNG dell'avventura come PNG importante della campagna */
export function npcFromAdventure(entry: AdventureEntry, id: string, adventureTitle: string): CampaignNpc {
  return {
    ...newNpc(id, entry.name),
    description: [entry.tag, entry.text].filter(Boolean).join(' — '),
    notes: t('Dall’avventura «{adventureTitle}»', { adventureTitle }),
  }
}

/** Luogo dell'avventura come Luogo della campagna (in Markdown, modificabile) */
export function locationFromAdventure(entry: AdventureEntry, id: string, adventureTitle: string, now?: number): CampaignLocation {
  const md = [`# ${entry.name}`, entry.tag && `> ${entry.tag}`, t('- Avventura: {adventureTitle}', { adventureTitle }), entry.text].filter(Boolean).join('\n\n')
  return newLocation(id, md, undefined, now)
}

/**
 * Cosa entra nella campagna collegando un'avventura: riferimento con l'avanzamento, schede del
 * bestiario, tracciati scelti, scontri preparati e fazioni. Stesso risultato per l'importazione
 * e per l'aggiunta dall'archivio.
 */
export function attachAdventure(adventure: Adventure, bestiary: AdventureBestiary, opts: AttachOptions): AttachPlan {
  const { adversaries, environments } = bestiaryFor(adventure, bestiary)
  const trackers = adventure.rules
    .filter((r) => opts.trackerRuleIds.includes(r.id))
    .map((r) => toolFromRule(r, adventure.title)?.tracker)
    .filter((t) => t !== undefined)
  const stated = parseInt(adventure.meta.partySize, 10)
  const planned = opts.prepareEncounters
    ? encounterPlansFor(adventure, adversaries, {
        pcCount: opts.pcCount || (Number.isFinite(stated) ? stated : 4),
        tier: (adventure.meta.tier ?? 1) as Tier,
        makeId: () => opts.makeId('enc'),
      }).filter((p) => p.entries.length > 0)
    : []
  const reused = planned.map((p) => opts.existingEncounters?.find((e) => e.name === p.name)?.id).filter((id) => id !== undefined)
  const encounters = planned.filter((p) => !opts.existingEncounters?.some((e) => e.name === p.name))
  const link = newCampaignAdventure(adventure, { active: opts.active, adversaryIds: adversaries.map((a) => a.id), environmentIds: environments.map((e) => e.id) })
  const existing = new Set(opts.existingFactions.map((f) => f.toLowerCase()))
  const factions = opts.createFactions
    ? (adventure.factions ?? []).filter((f) => f.name && !existing.has(f.name.toLowerCase())).map((f) => ({ id: opts.makeId('fac'), name: f.name, note: f.text.slice(0, 600) }))
    : []
  const knownNpcs = new Set((opts.existingNpcs ?? []).map(nameKey))
  const knownPlaces = new Set((opts.existingLocations ?? []).map(nameKey))
  const npcs = opts.castAndPlaces ? adventure.cast.filter((c) => c.name && !knownNpcs.has(nameKey(c.name))).map((c) => npcFromAdventure(c, opts.makeId('npc'), adventure.title)) : []
  const locations = opts.castAndPlaces
    ? adventure.locations.filter((l) => l.name && !knownPlaces.has(nameKey(l.name))).map((l) => locationFromAdventure(l, opts.makeId('loc'), adventure.title))
    : []
  return { link: { ...link, encounterIds: [...reused, ...encounters.map((p) => p.id)] }, adversaries, environments, trackers, encounters, factions, npcs, locations }
}

/** Voce dell'archivio del browser per il documento */
export function libraryEntryOf(adventure: Adventure): AdventureLibraryEntry {
  return {
    id: adventure.id,
    title: adventure.title,
    shareable: adventure.shareable,
    importedAt: adventure.origin.importedAt,
    origin: adventure.origin.kind,
    fileName: adventure.origin.fileName,
  }
}

/** «Il Faro Spento» → «il-faro-spento.md» */
export function adventureFileName(title: string, suffix = ''): string {
  return `${nameKey(title).replace(/ /g, '-') || 'avventura'}${suffix}.md`
}
