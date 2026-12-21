import { useState } from 'react'
import { campaignWishes, sessionEntry, sessionFeedback, WISH_STATUS_LABEL, type FeedbackDraft, type SessionFeedback, type WishStatus } from '../../rules/starsWishes.ts'
import { changeWishStatus, saveSessionFeedback } from '../../store/starsWishesActions.ts'
import { historyCommandStamp } from '../../store/historyCommandGuard.ts'
import { useStore } from '../../store/useStore.ts'
import type { CampaignHistoryEntry, PC } from '../../types.ts'
import { usePcsInPlay } from '../usePcsInPlay.ts'
import { Modal } from '../common.tsx'
import { Icon } from '../ui/Icon.tsx'
import { t } from '../../i18n/i18n.ts'

interface Row { key: string; from: string; fromPcId?: string; star: string; toPcId: string; wish: string }

const playerName = (pc: PC) => pc.player.trim() || pc.name
const authorLabel = (from: string) => from.trim() || t('Anonimo')

function initialRows(pcs: PC[], feedback: SessionFeedback | undefined): Row[] {
  const stars = feedback?.stars ?? [], wishes = (feedback?.wishes ?? []).filter((w) => w.status === 'open')
  const taken = new Set<string>()
  const pick = <T extends { id: string; from: string; fromPcId?: string }>(list: T[], match: (item: T) => boolean) => {
    const found = list.find((item) => !taken.has(item.id) && match(item))
    if (found) taken.add(found.id)
    return found
  }
  const row = (key: string, from: string, fromPcId?: string): Row => {
    const match = (item: { from: string; fromPcId?: string }) => fromPcId ? item.fromPcId === fromPcId : !item.fromPcId && item.from === from
    const star = pick(stars, match), wish = pick(wishes, match)
    return { key, from, ...(fromPcId ? { fromPcId } : {}), star: star?.text ?? '', toPcId: star?.toPcId ?? '', wish: wish?.text ?? '' }
  }
  const rows = [...pcs.map((pc) => row(pc.id, playerName(pc), pc.id)), row('gm', 'GM')]
  // partecipanti aggiunti a mano (o voci di PG che non sono più al tavolo)
  for (const item of [...stars, ...wishes]) {
    if (taken.has(item.id)) continue
    rows.push(row(`extra:${item.id}`, item.from, item.fromPcId))
  }
  return rows
}

/** Il giro di fine sessione: prima le stelle di tutti, poi i desideri di tutti, GM compreso. */
export function StarsWishesDialog({ session, onClose, onSaved }: { session: number; onClose: () => void; onSaved?: (entryId: string) => void }) {
  const pcs = usePcsInPlay()
  const allPcs = useStore((s) => s.pcs)
  const history = useStore((s) => s.campaign.history ?? [])
  const [expected] = useState(historyCommandStamp)
  const [rows, setRows] = useState<Row[]>(() => initialRows(pcs, sessionFeedback(sessionEntry(history, session))))
  const [extra, setExtra] = useState('')
  const [problem, setProblem] = useState('')
  const patch = (key: string, value: Partial<Row>) => setRows((current) => current.map((r) => r.key === key ? { ...r, ...value } : r))
  const nameOf = (id: string) => allPcs.find((p) => p.id === id)?.name ?? t('personaggio non più presente')

  function save() {
    const stars: FeedbackDraft[] = rows.map((r) => ({ from: r.from, ...(r.fromPcId ? { fromPcId: r.fromPcId } : {}), ...(r.toPcId ? { toPcId: r.toPcId } : {}), text: r.star }))
    const wishes: FeedbackDraft[] = rows.map((r) => ({ from: r.from, ...(r.fromPcId ? { fromPcId: r.fromPcId } : {}), text: r.wish }))
    const result = saveSessionFeedback(expected, session, stars, wishes)
    if (!result.entryId) return setProblem(result.problem ?? t('Stelle e desideri non salvati.'))
    onSaved?.(result.entryId)
    onClose()
  }

  return <Modal title={t('Stelle e desideri · sessione {session}', { session })} onClose={onClose} wide dirty={rows.some((r) => r.star.trim() || r.wish.trim())}>
    <div className="stack">
      <div className="callout stack tight">
        <p>{t('A fine sessione partecipano tutti, GM compreso. Prima un giro di')}{' '}<b>{t('stelle')}</b>{t(': un momento, una scena o il contributo di un altro giocatore che vi è piaciuto. Poi un giro di')}{' '}<b>{t('desideri')}</b>{t(': qualcosa che vorreste vedere nelle prossime sessioni.')}</p>
        <small>{t('Si ascolta e si annota, senza ribattere né giustificarsi. I desideri restano nell’elenco della preparazione finché il GM non li esaudisce o li lascia cadere. Chi preferisce può restare anonimo.')}</small>
      </div>
      <fieldset className="stack tight"><legend>{t('1 · Stelle')}</legend>
        {rows.map((r) => <div className="row tight" key={r.key} style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label className="field" style={{ flex: '1 1 18rem' }}><span>{t('Stella di {authorLabel}', { authorLabel: authorLabel(r.from) })}</span><input aria-label={t('Stella di {authorLabel}', { authorLabel: authorLabel(r.from) })} value={r.star} maxLength={600} onChange={(e) => patch(r.key, { star: e.target.value })} /></label>
          <label className="field"><span>{t('Dedicata a')}</span><select aria-label={t('Stella di {authorLabel} dedicata a', { authorLabel: authorLabel(r.from) })} value={r.toPcId} onChange={(e) => patch(r.key, { toPcId: e.target.value })}>
            <option value="">{t('La sessione in generale')}</option>
            {pcs.filter((p) => p.id !== r.fromPcId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            {r.toPcId && !pcs.some((p) => p.id === r.toPcId) && <option value={r.toPcId}>{nameOf(r.toPcId)}</option>}
          </select></label>
        </div>)}
      </fieldset>
      <fieldset className="stack tight"><legend>{t('2 · Desideri')}</legend>
        {rows.map((r) => <label className="field" key={r.key}><span>{t('Desiderio di {authorLabel}', { authorLabel: authorLabel(r.from) })}</span><input aria-label={t('Desiderio di {authorLabel}', { authorLabel: authorLabel(r.from) })} value={r.wish} maxLength={600} onChange={(e) => patch(r.key, { wish: e.target.value })} /></label>)}
      </fieldset>
      <div className="row tight" style={{ alignItems: 'flex-end' }}>
        <label className="field"><span>{t('Altro partecipante (vuoto = anonimo)')}</span><input aria-label={t('Altro partecipante')} value={extra} maxLength={80} onChange={(e) => setExtra(e.target.value)} /></label>
        <button type="button" className="small" onClick={() => { setRows([...rows, { key: `new:${crypto.randomUUID()}`, from: extra.trim(), star: '', toPcId: '', wish: '' }]); setExtra('') }}>{t('+ Aggiungi partecipante')}</button>
      </div>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" onClick={save}>{t('Salva stelle e desideri')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </div>
  </Modal>
}

/** Stelle e desideri di una voce dello storico, con lo stato dei desideri. */
export function EntryStarsWishes({ entry }: { entry: CampaignHistoryEntry }) {
  const pcs = useStore((s) => s.pcs)
  const feedback = sessionFeedback(entry)
  if (!feedback) return null
  const to = (id?: string) => id ? ` → ${pcs.find((p) => p.id === id)?.name ?? t('personaggio non più presente')}` : ''
  return <div className="stack tight" aria-label={t('Stelle e desideri della sessione {session}', { session: entry.session })}>
    <b><Icon name="star" />{' '}{t('Stelle e desideri')}</b>
    {feedback.stars.length > 0 && <ul style={{ margin: 0 }}>{feedback.stars.map((s) => <li key={s.id}><Icon name="star" label={t('Stella')} /> <b>{authorLabel(s.from)}</b>{to(s.toPcId)}: {s.text}</li>)}</ul>}
    {feedback.wishes.length > 0 && <ul style={{ margin: 0 }}>{feedback.wishes.map((w) => <li key={w.id}><Icon name="narrative-objectives" label={t('Desiderio')} /> <b>{authorLabel(w.from)}</b>: {w.text} <span className="tag">{WISH_STATUS_LABEL[w.status]}{w.resolvedSession ? t(' · sessione {resolvedSession}', { resolvedSession: w.resolvedSession }) : ''}</span></li>)}</ul>}
  </div>
}

/** I desideri ancora aperti di tutta la campagna: l'elenco da rileggere quando si prepara la prossima sessione. */
export function OpenWishesPanel() {
  const history = useStore((s) => s.campaign.history ?? [])
  const session = useStore((s) => s.session)
  const [problem, setProblem] = useState('')
  const open = campaignWishes(history, 'open'), closed = campaignWishes(history, 'all').filter((w) => w.wish.status !== 'open')
  const recorded = history.some((h) => h.session === session && !!sessionFeedback(h))
  const [dialog, setDialog] = useState(false)
  const set = (entryId: string, wishId: string, status: WishStatus) => setProblem(changeWishStatus(historyCommandStamp(), entryId, wishId, status) ?? '')
  return <section className="panel stack" aria-label={t('Stelle e desideri')}>
    <div className="row between">
      <div className="stack tight"><h3 style={{ margin: 0 }}>{t('Stelle e desideri')}</h3><small className="muted">{t('Il giro di fine sessione. I desideri aperti sono la lista da rileggere quando prepari.')}</small></div>
      <button className={recorded ? 'small' : 'primary'} onClick={() => setDialog(true)}>{recorded ? t('Modifica') : t('Raccogli')}{' '}{t('stelle e desideri · sessione {session}', { session })}…</button>
    </div>
    {open.length === 0 ? <small className="muted">{t('Nessun desiderio aperto.')}</small> : <ul aria-label={t('Desideri aperti')} style={{ margin: 0 }}>
      {open.map(({ entryId, session: from, wish }) => <li key={wish.id} className="row between" style={{ gap: '0.5rem' }}>
        <span><span className="tag">S{from}</span> <b>{authorLabel(wish.from)}</b>: {wish.text}</span>
        <span className="row tight">
          <button className="small" onClick={() => set(entryId, wish.id, 'granted')}>{t('Esaudito')}</button>
          <button className="small ghost" onClick={() => set(entryId, wish.id, 'dropped')}>{t('Lascia cadere')}</button>
        </span>
      </li>)}
    </ul>}
    {closed.length > 0 && <details><summary>{t('Desideri chiusi · {closedCount}', { closedCount: closed.length })}</summary><ul style={{ margin: 0 }}>
      {closed.map(({ entryId, session: from, wish }) => <li key={wish.id} className="row between" style={{ gap: '0.5rem' }}>
        <span><span className="tag">S{from}</span> {wish.text} <small className="muted">· {WISH_STATUS_LABEL[wish.status]}{wish.resolvedSession ? t(' nella sessione {resolvedSession}', { resolvedSession: wish.resolvedSession }) : ''}</small></span>
        <button className="small ghost" onClick={() => set(entryId, wish.id, 'open')}>{t('Riapri')}</button>
      </li>)}
    </ul></details>}
    {problem && <p role="alert">{problem}</p>}
    {dialog && <StarsWishesDialog session={session} onClose={() => setDialog(false)} />}
  </section>
}
