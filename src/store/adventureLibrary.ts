import { libraryEntryOf } from '../rules/adventure.ts'
import { ADVENTURE_PREFIX } from '../storage/adventureStore.ts'
import type { Adventure, AdventureLibraryEntry, CampaignAdventure } from '../types.ts'
import { type CampaignSlotDeps, defaultSlotDeps } from './campaignSlots.ts'

/** Voce dell'archivio con chi la usa e se il documento è ancora nel browser */
export interface LibraryItem extends AdventureLibraryEntry {
  /** Campagne che la usano (nomi) */
  campaigns: string[]
  inThisCampaign: boolean
  /** Il documento non è in questo browser (es. avventura privata dopo il ripristino di un backup) */
  missing: boolean
}

async function readDoc(id: string, deps: CampaignSlotDeps): Promise<Adventure | null> {
  try {
    const blob = await deps.getBlob(`${ADVENTURE_PREFIX}${id}`)
    if (!blob) return null
    const doc = JSON.parse(await blob.text()) as Adventure
    return doc?.schemaVersion === 1 ? doc : null
  } catch {
    return null
  }
}

async function archivedAdventures(id: string, deps: CampaignSlotDeps): Promise<CampaignAdventure[]> {
  try {
    const blob = await deps.getBlob(`campaign:${id}`)
    if (!blob) return []
    const data = JSON.parse(await blob.text()) as { slice?: { campaign?: { adventures?: CampaignAdventure[] } } }
    return data.slice?.campaign?.adventures ?? []
  } catch {
    return []
  }
}

/**
 * Avventure dell'archivio con le campagne che le usano. Le avventure importate prima
 * dell'archivio (nelle campagne o rimaste nel browser dopo aver eliminato una campagna)
 * entrano nell'elenco la prima volta che lo si apre.
 */
export async function libraryOverview(deps: CampaignSlotDeps = defaultSlotDeps): Promise<LibraryItem[]> {
  const state = deps.getState()
  const usage = new Map<string, string[]>()
  const record = (list: CampaignAdventure[], name: string) => list.forEach((a) => usage.set(a.adventureId, [...(usage.get(a.adventureId) ?? []), name]))
  record(state.campaign.adventures ?? [], state.campaign.name)
  for (const c of state.campaignIndex) {
    if (c.id !== state.activeCampaignId) record(await archivedAdventures(c.id, deps), c.name)
  }

  const docIds = new Set((await deps.listBlobKeys()).filter((k) => k.startsWith(ADVENTURE_PREFIX)).map((k) => k.slice(ADVENTURE_PREFIX.length)))
  const known = new Set(state.adventureLibrary.map((e) => e.id))
  const adopted: AdventureLibraryEntry[] = []
  for (const id of new Set([...usage.keys(), ...docIds])) {
    if (known.has(id) || !docIds.has(id)) continue
    const doc = await readDoc(id, deps)
    if (doc) adopted.push(libraryEntryOf(doc))
  }
  const library = [...state.adventureLibrary, ...adopted]
  if (adopted.length) {
    // lo stato può essere cambiato durante le letture: si aggiunge a quello di adesso
    const current = deps.getState().adventureLibrary
    deps.setState({ adventureLibrary: [...current, ...adopted.filter((a) => !current.some((e) => e.id === a.id))] })
  }

  const here = new Set((state.campaign.adventures ?? []).map((a) => a.adventureId))
  return library
    .map((e) => ({ ...e, campaigns: usage.get(e.id) ?? [], inThisCampaign: here.has(e.id), missing: !docIds.has(e.id) }))
    .sort((a, b) => a.title.localeCompare(b.title, 'it'))
}
