import type { CampaignHistoryEntry } from '../types.ts'
import { t } from '../i18n/i18n.ts'

export type PublicHistoryEntry = Pick<CampaignHistoryEntry, 'session' | 'title' | 'playerRecap'>

/** Rimuove cancelletti iniziali ed esegue l'escape di caratteri speciali Markdown */
export function escapeMarkdownHeader(text: string): string {
  const stripped = text.replace(/^#+\s*/, '')
  return stripped.replace(/([*_`~[\]])/g, '\\$1')
}

/** Formatta il titolo con il prefisso di sessione appropriato */
export function formatEntryTitle(session: number, rawTitle: string): string {
  const title = rawTitle.trim().replace(/^#+\s*/, '')
  if (!title || title.toLowerCase() === `sessione ${session}`) {
    return t('Sessione {session}', { session })
  }
  if (
    title.toLowerCase().startsWith(`sessione ${session} — `) ||
    title.toLowerCase().startsWith(`sessione ${session} - `) ||
    title.toLowerCase().startsWith('sessione ')
  ) {
    return title
  }
  return t('Sessione {session} — {title}', { session, title })
}

/** Formatta un singolo recap per la condivisione rapida in chat (testo semplice) */
export function recapToText(e: PublicHistoryEntry): string {
  const title = formatEntryTitle(e.session, e.title)
  return `📜 ${title}\n\n${e.playerRecap.trim()}`
}

/** Formatta un singolo recap in Markdown per Discord / Obsidian */
export function recapToMarkdown(e: PublicHistoryEntry): string {
  const title = formatEntryTitle(e.session, e.title)
  const escaped = escapeMarkdownHeader(title)
  return `## ${escaped}\n\n${e.playerRecap.trim()}`
}

export interface JournalOptions {
  from?: number
  to?: number
  order: 'asc' | 'desc'
}

/** Genera il diario completo della campagna in formato Markdown */
export function journalMarkdown(
  campaignName: string,
  entries: PublicHistoryEntry[],
  opt: JournalOptions = { order: 'asc' },
): string {
  const valid = entries.filter((e) => {
    if (!e.playerRecap || !e.playerRecap.trim()) return false
    if (opt.from !== undefined && e.session < opt.from) return false
    if (opt.to !== undefined && e.session > opt.to) return false
    return true
  })

  const sorted = [...valid].sort((a, b) => {
    return opt.order === 'asc' ? a.session - b.session : b.session - a.session
  })

  const headerTitle = campaignName.trim()
    ? t('Diario della campagna: {escapeMarkdownHeader}', { escapeMarkdownHeader: escapeMarkdownHeader(campaignName.trim()) })
    : t('Diario della campagna')
  const sections = sorted.map((e) => recapToMarkdown(e))

  if (sections.length === 0) {
    return t('# {headerTitle}\n\n(Nessun recap disponibile)', { headerTitle })
  }

  return `# ${headerTitle}\n\n${sections.join('\n\n---\n\n')}`
}
