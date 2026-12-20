import type { Campaign, CampaignFrame, PlayerScreenSettings } from '../types.ts'
import { historyAttachments } from '../rules/campaignHistory.ts'

export const BACKUP_BLOB_PREFIXES = ['map:custom-', 'handout:', 'portrait:', 'transcript:', 'history:', 'campaign:', 'adventure:'] as const

export function isBackupableKey(key: string): boolean {
  return BACKUP_BLOB_PREFIXES.some((prefix) => key.startsWith(prefix))
}

/** File della biblioteca audio: nel backup completo solo su richiesta del GM */
export const AUDIO_BLOB_PREFIX = 'audio:'

/** Chiavi accettate rileggendo un backup completo: quelle di sempre più l'audio, se il GM l'aveva incluso */
export function isRestorableKey(key: string): boolean {
  return isBackupableKey(key) || key.startsWith(AUDIO_BLOB_PREFIX)
}

/** Voce dell'archivio avventure: il documento resta anche quando nessuna campagna lo usa */
interface LibraryRef {
  id: string
  shareable?: boolean
}

/** Chiavi raggiungibili dallo stato; `book:index` è protetto dalla pulizia ma mai esportato. */
export function referencedBlobKeys(state: {
  campaign: Campaign
  campaignFrames: CampaignFrame[]
  playerScreen?: PlayerScreenSettings
  campaignIndex?: { id: string }[]
  adventureLibrary?: LibraryRef[]
  audioTracks?: { blobKey: string }[]
  pcs?: { portraitKey?: string | null }[]
  adversaries?: { portraitKey?: string | null }[]
  domainCards?: { image?: string }[]
}): Set<string> {
  const keys = new Set<string>(['book:index'])
  const add = (key: string | null | undefined) => {
    if (key) keys.add(key)
  }
  add(state.campaign.mapKey)
  add(state.campaign.frame?.mapKey)
  state.campaignFrames.forEach((frame) => add(frame.mapKey))
  add(state.playerScreen?.handoutKey)
  add(state.playerScreen?.portraitKey)
  state.pcs?.forEach((pc) => add(pc.portraitKey))
  state.adversaries?.forEach((adversary) => add(adversary.portraitKey))
  state.domainCards?.forEach((card) => add(card.image))
  state.campaign.npcs?.forEach((npc) => add(npc.portraitKey))
  state.campaign.history?.forEach((entry) => {
    add(entry.transcript?.blobKey)
    historyAttachments(entry).forEach((attachment) => add(attachment.blobKey))
  })
  state.campaign.adventures?.forEach((a) => add(`adventure:${a.adventureId}`))
  state.adventureLibrary?.forEach((a) => add(`adventure:${a.id}`))
  state.campaignIndex?.forEach((entry) => add(`campaign:${entry.id}`))
  // biblioteca audio: condivisa tra le campagne, mai nel backup completo (prefisso escluso)
  state.audioTracks?.forEach((t) => add(t.blobKey))
  return keys
}

interface AdventureRef {
  adventureId?: string
  shareable?: boolean
}

/**
 * Unisce i riferimenti della campagna attiva con quelli delle campagne archiviate.
 * Con `forBackup` toglie i documenti delle avventure non condivisibili (es. PDF
 * ufficiali), che come il manuale restano nel browser.
 */
export async function allReferencedBlobKeys(
  state: {
    campaign: Campaign
    campaignFrames: CampaignFrame[]
    playerScreen?: PlayerScreenSettings
    campaignIndex?: { id: string }[]
    adventureLibrary?: LibraryRef[]
    audioTracks?: { blobKey: string }[]
    pcs?: { portraitKey?: string | null }[]
    adversaries?: { portraitKey?: string | null }[]
    domainCards?: { image?: string }[]
  },
  getBlob: (key: string) => Promise<Blob | null | undefined>,
  opts: { forBackup?: boolean } = {},
): Promise<Set<string>> {
  const keys = referencedBlobKeys(state)
  const addPortrait = (entity: { portraitKey?: string | null }) => {
    if (entity.portraitKey) keys.add(entity.portraitKey)
  }
  const privateAdventures = new Set<string>()
  const addAdventures = (list: AdventureRef[] | undefined) =>
    list?.forEach((a) => {
      if (!a.adventureId) return
      keys.add(`adventure:${a.adventureId}`)
      if (!a.shareable) privateAdventures.add(`adventure:${a.adventureId}`)
    })
  addAdventures(state.campaign.adventures)
  addAdventures(state.adventureLibrary?.map((a) => ({ adventureId: a.id, shareable: a.shareable })))

  for (const c of state.campaignIndex ?? []) {
    const key = `campaign:${c.id}`
    const blob = await getBlob(key)
    if (!blob) continue
    try {
      const text = await blob.text()
      const data = JSON.parse(text)
      const slice = data.slice
      if (slice) {
        if (slice.campaign?.mapKey) keys.add(slice.campaign.mapKey)
        if (slice.campaign?.frame?.mapKey) keys.add(slice.campaign.frame.mapKey)
        if (slice.playerScreen?.handoutKey) keys.add(slice.playerScreen.handoutKey)
        if (slice.playerScreen?.portraitKey) keys.add(slice.playerScreen.portraitKey)
        if (Array.isArray(slice.pcs)) slice.pcs.forEach(addPortrait)
        if (Array.isArray(slice.campaign?.npcs)) slice.campaign.npcs.forEach(addPortrait)
        slice.campaign?.history?.forEach((entry: { transcript?: { blobKey?: string }; attachments?: { blobKey: string }[] }) => {
          if (entry.transcript?.blobKey) keys.add(entry.transcript.blobKey)
          historyAttachments(entry).forEach((attachment) => keys.add(attachment.blobKey))
        })
        addAdventures(slice.campaign?.adventures)
      }
    } catch {
      // Ignora errori di parsing su singoli blob di archivio
    }
  }

  // basta un riferimento non condivisibile perché il documento resti fuori dal backup
  if (opts.forBackup) privateAdventures.forEach((k) => keys.delete(k))
  return keys
}
