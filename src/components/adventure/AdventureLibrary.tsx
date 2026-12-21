import { useEffect, useState } from 'react'
import { attachAdventure, bestiaryFor, castPlacesLabel, preparedEncounters, toolFromRule } from '../../rules/adventure.ts'
import { deleteAdventure, loadAdventure, saveAdventure } from '../../storage/adventureStore.ts'
import { libraryOverview, type LibraryItem } from '../../store/adventureLibrary.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { Adventure } from '../../types.ts'
import { Empty, Modal } from '../common.tsx'
import { confirmDialog, notify } from '../ui/dialogStore.ts'
import { applyAttachPlan } from './adventureHooks.ts'
import { formatDate, t } from '../../i18n/i18n.ts'

const ORIGIN_LABEL = { pdf: 'PDF', docx: 'Word', markdown: 'Markdown', manual: t('scritta a mano') } as const

/** Avventure già importate in questo browser: si aggiungono alla campagna senza il file */
export function AdventureLibrary({ onClose, onAttached }: { onClose: () => void; onAttached: (adventureId: string) => void }) {
  const [items, setItems] = useState<LibraryItem[] | null>(null)
  const [error, setError] = useState('')
  const [reloads, setReloads] = useState(0)
  const [chosen, setChosen] = useState<Adventure | null>(null)

  useEffect(() => {
    let cancelled = false
    libraryOverview()
      .then((list) => !cancelled && setItems(list))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      cancelled = true
    }
  }, [reloads])

  async function choose(item: LibraryItem) {
    const doc = await loadAdventure(item.id).catch(() => null)
    if (doc) setChosen(doc)
    else notify(t('Il documento di «{title}» non è in questo browser.', { title: item.title }), { kind: 'error' })
  }

  async function remove(item: LibraryItem) {
    const ok = await confirmDialog({
      title: item.missing ? t('Togliere «{title}» dall’elenco?', { title: item.title }) : t('Eliminare «{title}» dall’archivio?', { title: item.title }),
      message: item.missing ? t('Il documento non è già più in questo browser.') : t('Il documento viene cancellato da questo browser. Per usarla di nuovo servirà il file originale.'),
      confirmLabel: item.missing ? t('Togli') : t('Elimina'),
      danger: !item.missing,
    })
    if (!ok) return
    if (!item.missing) await deleteAdventure(item.id).catch(() => undefined)
    useStore.getState().removeLibraryAdventure(item.id)
    setReloads((n) => n + 1)
  }

  return (
    <Modal title={t('Avventure nell’archivio')} onClose={onClose} wide>
      {chosen ? (
        <AttachOptions adventure={chosen} onBack={() => setChosen(null)} onAttached={onAttached} />
      ) : (
        <div className="stack">
          <small className="muted">{t('Ogni avventura importata resta in questo browser anche quando la togli da una campagna: da qui la aggiungi a quella attiva, con avanzamento e appunti nuovi.')}</small>
          {error && <div className="callout fear">{error}</div>}
          {!items && !error && <small role="status">{t('Lettura dell’archivio…')}</small>}
          {items?.length === 0 && <Empty>{t('L’archivio è vuoto: le avventure importate compariranno qui.')}</Empty>}
          {items?.map((item) => (
            <article key={item.id} className="panel row between">
              <div className="stack tight">
                <b>{item.title}</b>
                <small className="muted">
                  {ORIGIN_LABEL[item.origin]} · {t('{fileName} · importata il {date}', { fileName: item.fileName, date: formatDate(item.importedAt) })}
                  {item.shareable ? '' : t(' · resta solo in questo browser')}
                </small>
                <small>{item.campaigns.length ? t('Usata in: {join}', { join: item.campaigns.join(', ') }) : t('Nessuna campagna la usa')}</small>
                {item.missing && <small className="tag warn">{t('documento non presente in questo browser: reimporta il file')}</small>}
              </div>
              <span className="row tight">
                {item.inThisCampaign ? (
                  <span className="tag ok">{t('In questa campagna')}</span>
                ) : (
                  <button className="primary small" disabled={item.missing} onClick={() => void choose(item)}>
                    {t('Aggiungi a questa campagna…')}
                  </button>
                )}
                {(item.missing || item.campaigns.length === 0) && (
                  <button className="small ghost" onClick={() => void remove(item)}>
                    {item.missing ? t('Togli dall’elenco') : t('Elimina dall’archivio')}
                  </button>
                )}
              </span>
            </article>
          ))}
        </div>
      )}
    </Modal>
  )
}

/** Le stesse scelte dell'importazione: avventura attiva, tracciati, scontri preparati, fazioni */
function AttachOptions({ adventure, onBack, onAttached }: { adventure: Adventure; onBack: () => void; onAttached: (adventureId: string) => void }) {
  const hasActive = useStore((s) => (s.campaign.adventures ?? []).some((a) => a.status === 'active'))
  const pcCount = useStore((s) => s.pcs.length)
  const adversaries = useStore((s) => s.adversaries)
  const environments = useStore((s) => s.environments)
  const [active, setActive] = useState(!hasActive)
  const [trackers, setTrackers] = useState<string[]>([])
  const [encounters, setEncounters] = useState(true)
  const [factions, setFactions] = useState(false)
  const [castAndPlaces, setCastAndPlaces] = useState(true)
  const [saving, setSaving] = useState(false)

  const bestiary = bestiaryFor(adventure, { adversaries, environments })
  const lost = adventure.adversaryIds.length + adventure.environmentIds.length - bestiary.adversaries.length - bestiary.environments.length
  const trackerRules = adventure.rules.filter((r) => r.suggestion?.kind === 'tracker')
  const prepared = preparedEncounters(adventure).length

  async function attach() {
    setSaving(true)
    try {
      const store = useStore.getState()
      const plan = attachAdventure(adventure, bestiary, {
        active,
        trackerRuleIds: trackers,
        prepareEncounters: encounters,
        createFactions: factions,
        pcCount,
        existingFactions: store.campaign.factions.map((f) => f.name),
        castAndPlaces,
        existingNpcs: (store.campaign.npcs ?? []).map((n) => n.name),
        existingLocations: (store.campaign.locations ?? []).map((l) => l.name),
        existingEncounters: store.encounters,
        makeId: uid,
      })
      applyAttachPlan(plan)
      // documenti importati prima della copia delle schede: la si aggiunge ora
      if (!adventure.bestiary && bestiary.adversaries.length + bestiary.environments.length > 0) await saveAdventure({ ...adventure, bestiary }).catch(() => undefined)
      const extra = [plan.encounters.length && t('{v} scontri preparati', { v: plan.encounters.length }), plan.npcs.length + plan.locations.length && castPlacesLabel(plan.npcs.length, plan.locations.length)].filter(Boolean)
      notify(t('«{title}» aggiunta alla campagna.{v}', { title: adventure.title, v: extra.length ? ` ${extra.join('; ')}.` : '' }), { kind: 'success' })
      onAttached(adventure.id)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="stack">
      <h3 style={{ margin: 0 }}>{adventure.title}</h3>
      <label>
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />{' '}{t('Rendila l’avventura attiva della campagna')}
      </label>
      {trackerRules.map((r) => {
        const entry = toolFromRule(r, adventure.title)?.tracker
        return (
          <label key={r.id}>
            <input type="checkbox" checked={trackers.includes(r.id)} onChange={(e) => setTrackers(e.target.checked ? [...trackers, r.id] : trackers.filter((x) => x !== r.id))} />{' '}{t('Crea il tracciato')}{' '}<b>{entry?.name}</b>
          </label>
        )
      })}
      {prepared > 0 && (
        <label>
          <input type="checkbox" checked={encounters} onChange={(e) => setEncounters(e.target.checked)} />{' '}{t('Prepara gli scontri ({prepared}) in “Prepara scontro”', { prepared })}
        </label>
      )}
      {adventure.cast.length + adventure.locations.length > 0 && (
        <label>
          <input type="checkbox" checked={castAndPlaces} onChange={(e) => setCastAndPlaces(e.target.checked)} />{' '}{t('Porta nella campagna {castPlacesLabel}', { castPlacesLabel: castPlacesLabel(adventure.cast.length, adventure.locations.length) })}
        </label>
      )}
      {(adventure.factions?.length ?? 0) > 0 && (
        <label>
          <input type="checkbox" checked={factions} onChange={(e) => setFactions(e.target.checked)} />{' '}{t('Crea le fazioni nella campagna: {join}', { join: adventure.factions!.map((f) => f.name).join(', ') })}
        </label>
      )}
      <small className="muted">
        {t('Avversari e ambienti: {n} schede nel bestiario', { n: bestiary.adversaries.length + bestiary.environments.length })}
        {lost > 0 ? t('; {lost} non ci sono più e gli scontri le ignorano', { lost }) : ''}{t('. I pregenerati si aggiungono dalla scheda «Pregenerati» dell’avventura.')}
      </small>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button onClick={onBack}>{t('Indietro')}</button>
        <button className="primary" disabled={saving} onClick={() => void attach()}>
          {t('Aggiungi a questa campagna')}
        </button>
      </div>
    </div>
  )
}
