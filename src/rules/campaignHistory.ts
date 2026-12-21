import type { CampaignHistoryEntry, HistoryAttachment, PlayerScreenSettings } from '../types.ts'
import { t } from '../i18n/i18n.ts'

/** Allegati utilizzabili: dati importati malformati non bloccano Storico, backup o pulizia. */
export function historyAttachments(entry: { attachments?: unknown } | null | undefined): HistoryAttachment[] {
  const list = entry?.attachments
  if (!Array.isArray(list)) return []
  return list.flatMap((attachment): HistoryAttachment[] => {
    if (!attachment || typeof attachment !== 'object' || typeof attachment.id !== 'string' || typeof attachment.name !== 'string') return []
    if (typeof attachment.blobKey === 'string' && typeof attachment.mime === 'string' && Number.isFinite(attachment.size)) return [attachment]
    // I vecchi allegati usavano la chiave e lasciavano i metadati al file in IndexedDB.
    if (typeof attachment.key !== 'string' || !attachment.key.startsWith('history:')) return []
    return [{ id: attachment.id, name: attachment.name, blobKey: attachment.key, mime: '', size: 0 }]
  })
}

export function historyTags(text: string): string[] {
  return [...new Set(text.split(',').map((t) => t.trim()).filter(Boolean))]
}

function foldHistorySearch(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it')
}

/** La ricerca resta nel pannello privato del GM. */
export function matchesHistory(entry: CampaignHistoryEntry, query: string, selectedTags: string[]): boolean {
  const tags = entry.tags ?? []
  if (!selectedTags.every((tag) => tags.includes(tag))) return false
  const text = foldHistorySearch([t('sessione {session}', { session: entry.session }), entry.title, entry.playerRecap, entry.gmNotes, ...tags].join('\n'))
  return foldHistorySearch(query.trim()).split(/\s+/).every((word) => text.includes(word))
}

export function selectedRecapIds(settings: Pick<PlayerScreenSettings, 'campaignRecapEntryId' | 'campaignRecapEntryIds'>): string[] {
  return [...new Set(settings.campaignRecapEntryIds ?? (settings.campaignRecapEntryId ? [settings.campaignRecapEntryId] : []))]
}

export function recapSelection(ids: string[]): Pick<PlayerScreenSettings, 'showCampaignRecap' | 'campaignRecapEntryId' | 'campaignRecapEntryIds'> {
  const unique = [...new Set(ids)]
  return { showCampaignRecap: unique.length > 0, campaignRecapEntryId: unique[0] ?? null, campaignRecapEntryIds: unique }
}

/** Whitelist del confine pubblico: niente note, tag, allegati o istantanee. */
export function projectedRecaps(history: CampaignHistoryEntry[], settings: PlayerScreenSettings) {
  if (!settings.showCampaignRecap) return []
  const selected = new Set(selectedRecapIds(settings))
  return history.filter((entry) => selected.has(entry.id) && entry.playerRecap.trim())
    .sort((a, b) => a.session - b.session || a.createdAt - b.createdAt)
    .map(({ id, session, title, playerRecap }) => ({ id, session, title, playerRecap }))
}
