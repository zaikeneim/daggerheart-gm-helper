import { uid, useStore, defaultPlayerScreen, STORE_VERSION, type State, type Settings } from './useStore.ts'
import { emptyCampaign } from '../rules/campaign.ts'
import { withFreshIds } from '../rules/pcSheet.ts'
import { putBlob, getBlob, deleteBlob, listBlobKeys } from '../storage/blobStore.ts'
import { allReferencedBlobKeys } from '../storage/blobRefs.ts'
import { historyAttachments } from '../rules/campaignHistory.ts'
import { andaluriaHuntProblem, sanitizeAndaluriaHunt } from '../rules/andaluriaHunt.ts'
import type {
  Campaign,
  CampaignIndexEntry,
  Combat,
  Countdown,
  EncounterPlan,
  LastRoll,
  LogEntry,
  PC,
  PlayerScreenSettings,
} from '../types.ts'
import { t } from '../i18n/i18n.ts'

export interface CampaignSlice {
  pcs: PC[]
  fear: number
  session: number
  encounters: EncounterPlan[]
  campaign: Campaign
  combat: Combat | null
  countdowns: Countdown[]
  log: LogEntry[]
  notes: string
  settings: Settings
  playerScreen: PlayerScreenSettings
  lastRoll: LastRoll | null
}

export interface CampaignSlotDeps {
  getState: () => State
  setState: (patch: Partial<State>) => void
  putBlob: typeof putBlob
  getBlob: typeof getBlob
  deleteBlob: typeof deleteBlob
  listBlobKeys: typeof listBlobKeys
}

export const defaultSlotDeps: CampaignSlotDeps = {
  getState: () => useStore.getState(),
  setState: (patch) => useStore.setState(patch),
  putBlob,
  getBlob,
  deleteBlob,
  listBlobKeys,
}

/** Estrae dallo stato globale i soli campi che appartengono a una campagna */
export function sliceOf(state: State): CampaignSlice {
  return {
    pcs: state.pcs,
    fear: state.fear,
    session: state.session,
    encounters: state.encounters,
    campaign: state.campaign,
    combat: state.combat,
    countdowns: state.countdowns,
    log: state.log,
    notes: state.notes,
    settings: state.settings,
    playerScreen: state.playerScreen,
    lastRoll: state.lastRoll,
  }
}

/** Crea una slice vergine per una nuova campagna */
export function emptySlice(name: string): CampaignSlice {
  return {
    pcs: [],
    fear: 0,
    session: 1,
    encounters: [],
    campaign: { ...emptyCampaign(), name },
    combat: null,
    countdowns: [],
    log: [],
    notes: '',
    settings: { massiveDamage: false },
    playerScreen: defaultPlayerScreen(),
    lastRoll: null,
  }
}

/** Migra una slice archiviata assicurandosi che tutti i campi siano definiti e coerenti */
export function migrateSlice(slice: Partial<CampaignSlice>, _schemaVersion = 5): CampaignSlice {
  const camp = (slice.campaign as Partial<Campaign> | undefined) ?? emptyCampaign()
  const history = Array.isArray(camp.history) ? camp.history : []
  const huntProblem = camp.andaluriaHunt === undefined ? null : andaluriaHuntProblem(camp.andaluriaHunt)
  if (huntProblem) throw new Error(huntProblem)
  return {
    pcs: Array.isArray(slice.pcs) ? slice.pcs : [],
    fear: typeof slice.fear === 'number' ? slice.fear : 0,
    session: typeof slice.session === 'number' ? slice.session : 1,
    encounters: Array.isArray(slice.encounters) ? slice.encounters : [],
    campaign: {
      ...emptyCampaign(),
      ...camp,
      history,
      ...(camp.andaluriaHunt !== undefined ? { andaluriaHunt: sanitizeAndaluriaHunt(camp.andaluriaHunt) } : {}),
    },
    combat: slice.combat ?? null,
    countdowns: Array.isArray(slice.countdowns) ? slice.countdowns : [],
    log: Array.isArray(slice.log) ? slice.log : [],
    notes: typeof slice.notes === 'string' ? slice.notes : '',
    settings: slice.settings ?? { massiveDamage: false },
    playerScreen: slice.playerScreen ? { ...defaultPlayerScreen(), ...slice.playerScreen } : defaultPlayerScreen(),
    lastRoll: slice.lastRoll ?? null,
  }
}

/**
 * Passa alla campagna con targetId in modo transazionale:
 * 1. Salva la slice attiva in IndexedDB (`campaign:<activeId>`)
 * 2. Carica la slice target da IndexedDB
 * 3. Applica la slice target in memoria/localStorage con blackout attivo sullo schermo giocatori
 * 4. Rimuove il blob della campagna target
 */
export async function switchCampaign(targetId: string, deps: CampaignSlotDeps = defaultSlotDeps): Promise<void> {
  const state = deps.getState()
  if (targetId === state.activeCampaignId) return
  const targetEntry = state.campaignIndex.find((c) => c.id === targetId)
  if (!targetEntry) {
    throw new Error(t('Campagna non trovata: {targetId}', { targetId }))
  }

  const activeId = state.activeCampaignId
  const activeBlobKey = `campaign:${activeId}`
  const targetBlobKey = `campaign:${targetId}`

  // 1. Prepara il blob della campagna attiva
  const activeSlice = sliceOf(state)
  const activeBlob = new Blob([JSON.stringify({ schemaVersion: STORE_VERSION, slice: activeSlice })], {
    type: 'application/json',
  })

  // 2. Scrivi la campagna attiva in IndexedDB
  await deps.putBlob(activeBlobKey, activeBlob)

  // 3. Leggi la campagna target
  let targetBlob: Blob | undefined = undefined
  try {
    targetBlob = await deps.getBlob(targetBlobKey)
    if (!targetBlob) {
      throw new Error(t('Dati della campagna {targetId} non trovati nell\'archivio locale', { targetId }))
    }
  } catch (err) {
    await deps.deleteBlob(activeBlobKey).catch(() => undefined)
    throw err
  }

  // 4. Decodifica e migra
  let targetSlice: CampaignSlice
  try {
    const text = await targetBlob.text()
    const data = JSON.parse(text)
    targetSlice = migrateSlice(data.slice, data.schemaVersion)
  } catch (err) {
    await deps.deleteBlob(activeBlobKey).catch(() => undefined)
    throw new Error(t('File della campagna corrotto: {err}', { err: err instanceof Error ? err.message : String(err) }))
  }

  // Al cambio, forza blackout sullo schermo giocatori per privacy
  targetSlice.playerScreen = {
    ...targetSlice.playerScreen,
    blackout: true,
  }

  // Aggiorna l'indice
  const now = Date.now()
  const updatedIndex = state.campaignIndex.map((entry) => {
    if (entry.id === activeId) {
      return {
        ...entry,
        name: state.campaign.name,
        session: state.session,
        pcCount: state.pcs.length,
        updatedAt: now,
      }
    }
    if (entry.id === targetId) {
      return {
        ...entry,
        name: targetSlice.campaign.name,
        session: targetSlice.session,
        pcCount: targetSlice.pcs.length,
        updatedAt: now,
      }
    }
    return entry
  })

  // 5. Applica il nuovo stato in un'unica chiamata
  deps.setState({
    ...targetSlice,
    activeCampaignId: targetId,
    campaignIndex: updatedIndex,
  })

  // 6. Rimuovi il blob della campagna target (ora attiva in localStorage)
  await deps.deleteBlob(targetBlobKey).catch(() => undefined)
}

/** Crea una nuova campagna (immediatamente attiva o archiviata in IndexedDB) */
export async function createCampaign(
  name: string,
  opts?: { switchTo?: boolean },
  deps: CampaignSlotDeps = defaultSlotDeps,
): Promise<string> {
  const state = deps.getState()
  const newId = uid('camp')
  const cleanName = name.trim() || t('Nuova campagna')
  const newEntry: CampaignIndexEntry = {
    id: newId,
    name: cleanName,
    updatedAt: Date.now(),
    session: 1,
    pcCount: 0,
  }

  if (opts?.switchTo) {
    const activeId = state.activeCampaignId
    const activeSlice = sliceOf(state)
    const activeBlob = new Blob([JSON.stringify({ schemaVersion: STORE_VERSION, slice: activeSlice })], {
      type: 'application/json',
    })
    await deps.putBlob(`campaign:${activeId}`, activeBlob)

    const newSlice = emptySlice(cleanName)
    const now = Date.now()
    const updatedIndex = [
      ...state.campaignIndex.map((e) =>
        e.id === activeId
          ? {
              ...e,
              name: state.campaign.name,
              session: state.session,
              pcCount: state.pcs.length,
              updatedAt: now,
            }
          : e,
      ),
      newEntry,
    ]

    deps.setState({
      ...newSlice,
      activeCampaignId: newId,
      campaignIndex: updatedIndex,
    })
    return newId
  }

  // Crea inattiva (archiviata subito in IndexedDB)
  const newSlice = emptySlice(cleanName)
  const blob = new Blob([JSON.stringify({ schemaVersion: STORE_VERSION, slice: newSlice })], {
    type: 'application/json',
  })
  await deps.putBlob(`campaign:${newId}`, blob)

  deps.setState({
    campaignIndex: [...state.campaignIndex, newEntry],
  })
  return newId
}

/** Duplica una campagna (attiva o archiviata) */
export async function duplicateCampaign(
  id: string,
  name: string,
  deps: CampaignSlotDeps = defaultSlotDeps,
): Promise<string> {
  const state = deps.getState()
  const cleanName = name.trim() || t('{name} (copia)', { name: state.campaign.name })
  const newId = uid('camp')

  let sourceSlice: CampaignSlice
  if (id === state.activeCampaignId) {
    sourceSlice = sliceOf(state)
  } else {
    const blob = await deps.getBlob(`campaign:${id}`)
    if (!blob) throw new Error(t('Campagna non trovata: {id}', { id }))
    const text = await blob.text()
    const data = JSON.parse(text)
    sourceSlice = migrateSlice(data.slice, data.schemaVersion)
  }

  const duplicatedSlice: CampaignSlice = {
    ...JSON.parse(JSON.stringify(sourceSlice)),
    campaign: {
      ...sourceSlice.campaign,
      name: cleanName,
    },
  }

  const blob = new Blob([JSON.stringify({ schemaVersion: STORE_VERSION, slice: duplicatedSlice })], {
    type: 'application/json',
  })
  await deps.putBlob(`campaign:${newId}`, blob)

  const newEntry: CampaignIndexEntry = {
    id: newId,
    name: cleanName,
    updatedAt: Date.now(),
    session: duplicatedSlice.session,
    pcCount: duplicatedSlice.pcs.length,
  }

  deps.setState({
    campaignIndex: [...state.campaignIndex, newEntry],
  })
  return newId
}

/** Elimina una campagna archiviata (non è possibile eliminare la campagna attiva) */
export async function deleteCampaign(
  id: string,
  opts: { deleteFiles: boolean },
  deps: CampaignSlotDeps = defaultSlotDeps,
): Promise<void> {
  const state = deps.getState()
  if (id === state.activeCampaignId) {
    throw new Error(t('Non è possibile eliminare la campagna attiva.'))
  }

  if (opts.deleteFiles) {
    const blob = await deps.getBlob(`campaign:${id}`)
    if (blob) {
      try {
        const text = await blob.text()
        const data = JSON.parse(text)
        const slice = data.slice as CampaignSlice
        if (slice) {
          const targetKeys = new Set<string>()
          if (slice.campaign?.mapKey) targetKeys.add(slice.campaign.mapKey)
          if (slice.campaign?.frame?.mapKey) targetKeys.add(slice.campaign.frame.mapKey)
          if (slice.playerScreen?.handoutKey) targetKeys.add(slice.playerScreen.handoutKey)
          if (slice.playerScreen?.portraitKey) targetKeys.add(slice.playerScreen.portraitKey)
          slice.pcs?.forEach((pc) => { if (pc.portraitKey) targetKeys.add(pc.portraitKey) })
          slice.campaign?.npcs?.forEach((npc) => { if (npc.portraitKey) targetKeys.add(npc.portraitKey) })
          slice.campaign?.history?.forEach((e) => {
            if (e.transcript?.blobKey) targetKeys.add(e.transcript.blobKey)
            historyAttachments(e).forEach((attachment) => targetKeys.add(attachment.blobKey))
          })

          // File protetti usati da altre campagne (attiva + altre archiviate)
          const otherCampaignIndex = state.campaignIndex.filter((c) => c.id !== id)
          const protectedKeys = await allReferencedBlobKeys(
            {
              campaign: state.campaign,
              campaignFrames: state.campaignFrames,
              playerScreen: state.playerScreen,
              pcs: state.pcs,
              adversaries: state.adversaries,
              campaignIndex: otherCampaignIndex,
              adventureLibrary: state.adventureLibrary,
            },
            deps.getBlob,
          )

          // Elimina solo i file non condivisi
          for (const key of targetKeys) {
            if (!protectedKeys.has(key)) {
              await deps.deleteBlob(key).catch(() => undefined)
            }
          }
        }
      } catch {
        // Ignora errori di parsing durante l'eliminazione
      }
    }
  }

  // Elimina il blob della campagna
  await deps.deleteBlob(`campaign:${id}`)

  // Aggiorna l'indice
  deps.setState({
    campaignIndex: state.campaignIndex.filter((c) => c.id !== id),
  })
}

/** Rinomina una campagna (attiva o archiviata) */
export async function renameCampaign(
  id: string,
  name: string,
  deps: CampaignSlotDeps = defaultSlotDeps,
): Promise<void> {
  const state = deps.getState()
  const cleanName = name.trim() || t('Senza titolo')
  const now = Date.now()

  if (id === state.activeCampaignId) {
    deps.setState({
      campaign: { ...state.campaign, name: cleanName },
      campaignIndex: state.campaignIndex.map((c) =>
        c.id === id ? { ...c, name: cleanName, updatedAt: now } : c,
      ),
    })
    return
  }

  const blob = await deps.getBlob(`campaign:${id}`)
  if (!blob) throw new Error(t('Campagna non trovata: {id}', { id }))
  const text = await blob.text()
  const data = JSON.parse(text)
  const slice = migrateSlice(data.slice, data.schemaVersion)
  slice.campaign.name = cleanName

  const updatedBlob = new Blob([JSON.stringify({ schemaVersion: STORE_VERSION, slice })], {
    type: 'application/json',
  })
  await deps.putBlob(`campaign:${id}`, updatedBlob)

  deps.setState({
    campaignIndex: state.campaignIndex.map((c) =>
      c.id === id ? { ...c, name: cleanName, updatedAt: now } : c,
    ),
  })
}

async function readArchivedSlice(id: string, deps: CampaignSlotDeps): Promise<CampaignSlice> {
  const blob = await deps.getBlob(`campaign:${id}`)
  if (!blob) throw new Error(t('Campagna non trovata: {id}', { id }))
  const data = JSON.parse(await blob.text())
  return migrateSlice(data.slice, data.schemaVersion)
}

/** PG di un'altra campagna, per importarli in quella attiva */
export async function pcsOfCampaign(id: string, deps: CampaignSlotDeps = defaultSlotDeps): Promise<PC[]> {
  const state = deps.getState()
  if (id === state.activeCampaignId) return state.pcs
  return (await readArchivedSlice(id, deps)).pcs
}

/**
 * Copia dei PG in un'altra campagna senza cambiare quella attiva: le copie hanno id nuovi.
 * Restituisce quanti PG ha aggiunto.
 */
export async function copyPcsToCampaign(pcs: PC[], targetId: string, deps: CampaignSlotDeps = defaultSlotDeps): Promise<number> {
  const state = deps.getState()
  const copies = pcs.map(withFreshIds)
  if (targetId === state.activeCampaignId) {
    deps.setState({ pcs: [...state.pcs, ...copies] })
    return copies.length
  }
  if (!state.campaignIndex.some((c) => c.id === targetId)) throw new Error(t('Campagna non trovata: {targetId}', { targetId }))
  const slice = await readArchivedSlice(targetId, deps)
  const updated: CampaignSlice = { ...slice, pcs: [...slice.pcs, ...copies] }
  await deps.putBlob(`campaign:${targetId}`, new Blob([JSON.stringify({ schemaVersion: STORE_VERSION, slice: updated })], { type: 'application/json' }))
  deps.setState({
    campaignIndex: state.campaignIndex.map((c) => (c.id === targetId ? { ...c, pcCount: updated.pcs.length, updatedAt: Date.now() } : c)),
  })
  return copies.length
}
