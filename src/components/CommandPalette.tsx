import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { NAV_ITEMS } from '../data/appNavigation.ts'
import { RULES } from '../data/rules.ts'
import { navigate, type Route } from '../router.ts'
import { domainLabel } from '../rules/constants.ts'
import { fold } from '../storage/bookIndex.ts'
import { useStore } from '../store/useStore.ts'
import { CAMPAIGN_TAB_SLUG } from '../views/campaignTab.ts'
import { Empty, Modal } from './common.tsx'
import { RuleCard } from './rules/RulesBrowser.tsx'
import { AdversaryBlock, EnvironmentBlock } from './StatBlocks.tsx'
import { Icon, type IconName } from './ui/Icon.tsx'
import { domainIconName } from './ui/gameGlyphs.ts'
import { armorCatalogEntry, lootCatalogEntry, PRINTED_CARDS_TAB, printedCatalogEntry, weaponCatalogEntry } from './cards/catalogEntries.ts'
import { PrintedCardPreview } from './cards/PrintedCardPreview.tsx'
import { usePrintedCards } from '../storage/printedCards.ts'
import { searchHistoryAttachments } from './campaign/searchHistoryAttachments.ts'
import { forgetRecent, highlightRanges, queryVariants, rankResult, readRecent, rememberRecent } from './paletteSearch.ts'
import type { CampaignHistoryEntry } from '../types.ts'
import { cardTypeLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'

interface Result {
  id: string
  title: string
  group: string
  icon: IconName
  terms?: string[]
  route?: Route
  run?: () => void
  preview?: ReactNode
  attachmentKey?: string
}

type Command = Pick<Result, 'id' | 'title' | 'icon' | 'run' | 'terms'>
const archive: Route = { view: 'campaign', tab: CAMPAIGN_TAB_SLUG.history }
type FileSearch = Awaited<ReturnType<typeof searchHistoryAttachments>>

interface AttachmentSearch {
  campaignId: string
  history: CampaignHistoryEntry[]
  query: string
  results?: FileSearch
  progress?: { name: string; page: number; pages: number }
}

function Highlighted({ title, variants }: { title: string; variants: string[] }) {
  const ranges = variants.length ? highlightRanges(title, variants) : []
  if (!ranges.length) return <>{title}</>
  const parts: ReactNode[] = []
  let from = 0
  ranges.forEach(([start, end], index) => {
    parts.push(title.slice(from, start), <mark key={index}>{title.slice(start, end)}</mark>)
    from = end
  })
  parts.push(title.slice(from))
  return <>{parts}</>
}

/** Montato soltanto nello spazio di lavoro GM, con l'archivio della campagna corrente. */
export function CommandPalette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('')
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [recent, setRecent] = useState(readRecent)
  const search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const state = useStore()
  const { index: printedIndex, loading: printedLoading } = usePrintedCards()
  const { campaign } = state
  const [includeScans, setIncludeScans] = useState(false)
  const hasPdfAttachments = campaign.history.some((entry) => entry.attachments?.some((file) => file.name.toLowerCase().endsWith('.pdf')))
  const [fileSearch, setFileSearch] = useState<AttachmentSearch | null>(null)
  const fileController = useRef<AbortController | null>(null)
  useEffect(() => () => fileController.current?.abort(), [state.activeCampaignId, campaign.history])
  const items = useMemo<Result[]>(() => [
    ...commands.map((command) => ({ ...command, group: t('Azioni') })),
    ...NAV_ITEMS.map((item) => ({
      id: `nav-${item.label}`, title: item.label, icon: item.icon, group: t('Sezioni'), route: item.route,
    })),
    ...RULES.map((rule) => ({
      id: `rule-${rule.id}`, title: rule.title, icon: 'study-rules' as const, group: t('Regole'),
      terms: rule.tags, route: { view: 'reference' as const, id: rule.id }, preview: <RuleCard rule={rule} />,
    })),
    ...state.domainCards.map((card) => ({
      id: `card-${card.id}`, title: card.name, icon: domainIconName(card.domain), group: t('Carte'),
      terms: [card.domain, domainLabel(card.domain), card.text], route: { view: 'bestiary' as const, tab: 'carte' },
      preview: <><p className="muted">{t('{domainLabel} · Livello {level} · {cardTypeLabel} · Richiamo {recallCost}', { domainLabel: domainLabel(card.domain), level: card.level, cardTypeLabel: cardTypeLabel(card.type), recallCost: card.recallCost })}</p><p className="search-preview-text">{card.text}</p></>,
    })),
    ...(printedIndex?.cards.map(printedCatalogEntry).map((entry): Result => ({
      ...entry, id: `printed-${entry.id}`, group: t('Carte stampabili'),
      route: { view: 'bestiary', tab: PRINTED_CARDS_TAB },
      preview: <><p className="muted">{entry.subtitle}</p><PrintedCardPreview card={entry.card} /></>,
    })) ?? []),
    ...[
      { tab: 'armi', group: t('Armi'), entries: state.weapons.map(weaponCatalogEntry) },
      { tab: 'armature', group: t('Armature'), entries: state.armors.map(armorCatalogEntry) },
      { tab: 'bottino', group: t('Bottino'), entries: state.loot.map(lootCatalogEntry) },
    ].flatMap(({ tab, group, entries }) => entries.map((entry): Result => ({
      ...entry, id: `${tab}-${entry.id}`, group, route: { view: 'bestiary', tab },
      preview: <><p className="muted">{entry.subtitle}</p><p className="search-preview-text">{entry.text || t('Nessuna descrizione registrata.')}</p></>,
    }))),
    ...state.pcs.map((pc) => ({
      id: `pc-${pc.id}`, title: pc.name, icon: 'session-npc' as const, group: t('Personaggi'), terms: [pc.player],
      route: { view: 'party' as const, id: pc.id },
    })),
    ...state.adversaries.map((adversary) => ({
      id: `adversary-${adversary.id}`, title: adversary.name, icon: 'session-adversary' as const, group: t('Avversari'),
      terms: [adversary.description, adversary.motives], route: { view: 'bestiary' as const, tab: 'avversari' },
      preview: <AdversaryBlock a={adversary} />,
    })),
    ...state.environments.map((environment) => ({
      id: `environment-${environment.id}`, title: environment.name, icon: 'session-environment' as const, group: t('Ambienti'),
      terms: [environment.description], route: { view: 'bestiary' as const, tab: 'ambienti' },
      preview: <EnvironmentBlock e={environment} />,
    })),
    ...(campaign.npcs ?? []).map((npc) => ({
      id: `npc-${npc.id}`, title: npc.name, icon: 'session-npc' as const, group: t('PNG'),
      terms: [npc.description, npc.motivation, npc.notes], route: { view: 'campaign' as const, tab: CAMPAIGN_TAB_SLUG.npcs },
      preview: <div className="stack search-preview-text">{[npc.description, npc.motivation, npc.notes].filter(Boolean).map((text, index) => <p key={index}>{text}</p>)}{npc.features.map((feature) => <section key={feature.id}><h4>{feature.name}</h4><p>{feature.trigger}</p><p>{feature.effect}</p></section>)}</div>,
    })),
    ...(campaign.locations ?? []).map((place) => ({
      id: `location-${place.id}`, title: place.name, icon: 'session-location' as const, group: t('Luoghi'),
      terms: [place.markdown, place.notes], route: { view: 'campaign' as const, tab: CAMPAIGN_TAB_SLUG.locations },
      preview: <p className="search-preview-text">{(place.notes || place.markdown).slice(0, 800)}</p>,
    })),
    ...campaign.history.flatMap((entry): Result[] => [
      { id: `entry-${entry.id}`, title: entry.title, icon: 'archive', group: t('Sessioni'),
        terms: [`sessione ${entry.session}`, entry.playerRecap, entry.gmNotes, ...(entry.tags ?? [])], route: archive,
        preview: <p className="search-preview-text">{[entry.playerRecap, entry.gmNotes].filter(Boolean).join('\n\n') || t('Sessione {session}', { session: entry.session })}</p> },
      ...(entry.attachments ?? []).map((file) => ({
        id: `attachment-${entry.id}-${file.id}`, title: file.name, icon: 'text' as const, group: t('Documenti'), terms: [entry.title],
        route: archive, attachmentKey: file.blobKey, preview: <p>{t('Allegato a «{title}», sessione {session}', { title: entry.title, session: entry.session })}.</p>,
      })),
    ]),
    ...(campaign.calendar?.entries ?? []).map((event) => ({
      id: `event-${event.id}`, title: event.title, icon: 'narrative-timeline' as const, group: t('Eventi'),
      terms: [event.notes, event.participants], route: { view: 'campaign' as const, tab: CAMPAIGN_TAB_SLUG.calendar },
      preview: <p className="search-preview-text">{event.notes || event.participants || event.title}</p>,
    })),
    ...[
      { id: 'notes-session', text: state.notes, title: t('Note di sessione'), view: 'session' as const },
      { id: 'notes-campaign', text: campaign.notes, title: t('Note di campagna'), view: 'campaign' as const },
    ].filter(({ text }) => text.trim())
      .map(({ id, text, title, view }): Result => ({
        id, title, icon: 'text', group: t('Appunti'),
        terms: [text], route: { view }, preview: <p className="search-preview-text">{text}</p>,
      })),
  // La ricerca rilegge solo lo stato locale e i comandi correnti.
  ], [commands, state, campaign, printedIndex])
  const normalized = fold(query.trim())
  const currentFileSearch = fileSearch?.campaignId === state.activeCampaignId && fileSearch.history === campaign.history && fileSearch.query === normalized ? fileSearch : null
  const reading = !!currentFileSearch && !currentFileSearch.results
  const fileMatches = currentFileSearch?.results?.matches
  const groups = [...new Set(items.map((item) => item.group))]
  const preview = items.find((item) => item.id === previewId)
  const variants = useMemo(() => normalized ? queryVariants(normalized) : [], [normalized])
  // Senza termine, i risultati aperti di recente precedono azioni e sezioni.
  const recentItems = !normalized && !group
    ? recent.map((id) => items.find((item) => item.id === id)).filter((item): item is Result => !!item)
    : []
  const matches = [
    ...recentItems.map((item) => ({ item, rank: 9, recent: true })),
    ...items
      .filter((item) => (!group || item.group === group) && (normalized || group || item.group === t('Azioni') || item.group === t('Sezioni')))
      .filter((item) => !recentItems.includes(item))
      .map((item) => ({
        item,
        recent: false,
        rank: (normalized ? rankResult(item, variants) : 1) || (item.attachmentKey && fileMatches?.has(item.attachmentKey) ? 1 : 0),
      }))
      .filter((match) => match.rank > 0)
      .sort((a, b) => b.rank - a.rank),
  ]
  const shown = matches.slice(0, 24)

  function cancelFileSearch() {
    fileController.current?.abort()
    setFileSearch(null)
  }

  async function searchFiles() {
    const request = new AbortController()
    fileController.current?.abort()
    fileController.current = request
    const snapshot = { campaignId: state.activeCampaignId, history: campaign.history, query: normalized }
    setFileSearch(snapshot)
    const results = await searchHistoryAttachments(snapshot.history, snapshot.query, request.signal, {
      includeScans: hasPdfAttachments && includeScans,
      onScanPage: (progress) => {
        if (!request.signal.aborted) setFileSearch({ ...snapshot, progress })
      },
    })
    if (!request.signal.aborted) setFileSearch({ ...snapshot, results })
  }

  function choose(item: Result) {
    setRecent(rememberRecent(item.id))
    if (item.preview) {
      setPreviewId(item.id)
      return
    }
    onClose()
    if (item.route) navigate(item.route)
    item.run?.()
  }

  function onArrow(event: KeyboardEvent) {
    const buttons = [...(list.current?.querySelectorAll('button') ?? [])]
    if (event.key === 'Enter' && event.target === search.current && shown[0]) {
      event.preventDefault()
      choose(shown[0].item)
    }
    if (!buttons.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return
    const index = buttons.findIndex((button) => button === event.target)
    if (index < 0 && event.target !== search.current) return
    event.preventDefault()
    const next = index < 0 ? (event.key === 'ArrowDown' ? 0 : buttons.length - 1) : index + (event.key === 'ArrowDown' ? 1 : -1)
    const target = buttons[next] ?? search.current
    target?.focus()
  }

  return (
    <Modal title={t('Cerca nel tavolo')} wide onClose={onClose}>
      {preview ? (
        <div className="stack">
          <div className="row between">
            <button type="button" className="small" autoFocus onClick={() => setPreviewId(null)}>{t('Torna ai risultati')}</button>
            {preview.route && <button type="button" className="small ghost" onClick={() => { navigate(preview.route!); onClose() }}>{t('Apri la sezione')}</button>}
          </div>
          {preview.group !== t('Regole') && <h3><Icon name={preview.icon} /> {preview.title}</h3>}
          {preview.preview}
          {preview.attachmentKey && fileMatches?.has(preview.attachmentKey) && (
            <section className="panel stack tight">
              <h4>{t('Estratto dell’allegato')}</h4>
              <p className="search-preview-text">{fileMatches.get(preview.attachmentKey)}</p>
            </section>
          )}
        </div>
      ) : (
        <div className="stack command-palette" onKeyDown={onArrow}>
          <div className="row">
            <input ref={search} type="search" autoFocus className="grow" aria-label={t('Termine di ricerca')} placeholder={t('Regola, carta o nome…')} value={query} onChange={(event) => { cancelFileSearch(); setQuery(event.target.value) }} />
            <select aria-label={t('Categoria dei risultati')} value={group} onChange={(event) => { cancelFileSearch(); setGroup(event.target.value) }}>
              <option value="">{t('Tutte le categorie')}</option>
              {groups.map((category) => <option key={category}>{category}</option>)}
            </select>
          </div>
          {group === t('Documenti') && <div className="row tight">
            <button type="button" className="small" disabled={!normalized} onClick={reading ? cancelFileSearch : () => void searchFiles()}>
              {reading ? t('Interrompi ricerca') : t('Cerca nel testo degli allegati')}
            </button>
            {hasPdfAttachments && <label>
              <input type="checkbox" checked={includeScans} onChange={(event) => { cancelFileSearch(); setIncludeScans(event.target.checked) }} />
              {t('Includi scansioni PDF (OCR locale)')}
            </label>}
            {reading && <span role="status" className="search-preview-text">{currentFileSearch.progress
              ? t('OCR di {name}, pagina {page} di {pages}…', { name: currentFileSearch.progress.name, page: currentFileSearch.progress.page, pages: currentFileSearch.progress.pages })
              : t('Lettura degli allegati…')}</span>}
            {currentFileSearch?.results && <span className="muted" role="status">
              {t('Documenti letti: {readable}', { readable: currentFileSearch.results.readable })}
              {currentFileSearch.results.unreadable > 0 && t(' · non leggibili: {unreadable}', { unreadable: currentFileSearch.results.unreadable })}
              {currentFileSearch.results.failedPages > 0 && t(' · pagine PDF saltate: {failedPages}', { failedPages: currentFileSearch.results.failedPages })}
            </span>}
          </div>}
          <div className="row between">
            <p className="muted palette-count" role="status">{matches.length > shown.length ? t('{shownCount} di ', { shownCount: shown.length }) : ''}{t('{matchesCount} risultati', { matchesCount: matches.length })}</p>
            {recentItems.length > 0 && <button type="button" className="small ghost" onClick={() => { forgetRecent(); setRecent([]) }}>{t('Dimentica i recenti')}</button>}
          </div>
          {shown.length ? (
            <ul className="palette-results" ref={list}>
              {shown.map(({ item, recent: isRecent }) => (
                <li key={item.id}>
                  <button type="button" onClick={() => choose(item)}>
                    <Icon name={item.icon} /> <span><Highlighted title={item.title} variants={variants} /></span><small>{isRecent ? t('Recente · {group}', { group: item.group }) : item.group}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : currentFileSearch && !currentFileSearch.results ? null
            : printedLoading && !group
              ? <p className="muted" role="status">{t('Cerco anche nelle carte stampabili…')}</p>
              : <Empty>{t('Nessun risultato. Prova un altro termine o cambia categoria.')}</Empty>}
        </div>
      )}
    </Modal>
  )
}
