import { lazy, Suspense, useState } from 'react'
import { Empty, Field, Modal, NumberField } from '../components/common.tsx'
import { CountdownCard } from '../components/CountdownCard.tsx'
import { THREAT_BEAT_TEMPLATES } from '../data/narrative.ts'
import { useStore } from '../store/useStore.ts'
import { UNDERWATER_COUNTDOWN } from '../rules/variants.ts'
import type { Countdown, CountdownKind, CountdownMode } from '../types.ts'
import { t } from '../i18n/i18n.ts'

type Draft = Omit<Countdown, 'id' | 'triggeredTimes'> & { id?: string }

const emptyDraft = (): Draft => ({
  name: '',
  start: 6,
  current: 6,
  mode: 'standard',
  kind: 'normal',
  longTerm: false,
  trigger: '',
  beats: {},
})

const PRESETS: { label: string; draft: Partial<Draft> }[] = [
  { label: t('Rinforzi in arrivo (4)'), draft: { name: t('Rinforzi in arrivo'), start: 4, trigger: t('Arrivano i rinforzi nemici') } },
  { label: t('Rituale (6, conseguenza)'), draft: { name: t('Il rituale si compie'), start: 6, kind: 'consequence', trigger: t('Il rituale è completo') } },
  { label: t('Raggiungere un obiettivo (6, progresso)'), draft: { name: t('Obiettivo'), start: 6, kind: 'progress', trigger: t('I PG raggiungono l’obiettivo') } },
  { label: t('Crollo (decrescente 5)'), draft: { name: t('La caverna crolla'), start: 5, mode: 'decreasing', trigger: t('Un altro pezzo di volta cede') } },
  { label: t('Fiato sott\'acqua (3)'), draft: { ...UNDERWATER_COUNTDOWN } },
  { label: t('Minaccia a lungo termine (8)'), draft: { name: t('La minaccia avanza'), start: 8, longTerm: true, trigger: t('La minaccia si compie') } },
]
const ChaseDialog = lazy(() => import('../components/ChaseDialog.tsx').then((m) => ({ default: m.ChaseDialog })))

export function CountdownView() {
  const countdowns = useStore((s) => s.countdowns)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [chases, setChases] = useState(false)

  return (
    <div className="stack">
      <div className="row between">
        <h2>{t('Conti alla rovescia')}</h2>
        <div className="row tight">
          <button onClick={() => setChases(true)}>{t('Inseguimenti…')}</button>
          <select
            value=""
            aria-label={t('Nuovo da un modello')}
            onChange={(e) => {
              const p = PRESETS[parseInt(e.target.value, 10)]
              if (p) setDraft({ ...emptyDraft(), ...p.draft, current: p.draft.start ?? 6 })
            }}
          >
            <option value="">{t('Da modello…')}</option>
            {PRESETS.map((p, i) => (
              <option key={p.label} value={i}>
                {p.label}
              </option>
            ))}
          </select>
          <button className="primary" onClick={() => setDraft(emptyDraft())}>
            {t('+ Nuovo conto alla rovescia')}
          </button>
        </div>
      </div>
      <div className="callout">
        <small>
          {t('Un conto alla rovescia scatta quando arriva a 0.')}{' '}<b>{t('Progresso')}</b>{t(': avanza coi successi dei PG.')}{' '}<b>{t('Conseguenza')}</b>{t(': avanza coi fallimenti e i tiri con Paura. Quelli')}{' '}<b>{t('a lungo termine')}</b>{' '}{t('avanzano al riposo lungo, non al breve; un interludio dipende dall\'innesco dichiarato.')}{' '}<b>{t('Pausa')}</b>{' '}{t('ferma tiri, riposi e pulsanti finché il GM non lo riprende.')}
        </small>
      </div>
      {countdowns.length === 0 ? (
        <Empty>{t('Nessun conto alla rovescia. Usane uno per rituali, rinforzi, inseguimenti o minacce che crescono tra una sessione e l\'altra.')}</Empty>
      ) : (
        <div className="grid cols-3">
          {countdowns.map((cd) => (
            <CountdownCard key={cd.id} cd={cd} onEdit={() => setDraft(cd)} />
          ))}
        </div>
      )}
      {draft && <CountdownEditor draft={draft} onClose={() => setDraft(null)} />}
      {chases && <Suspense fallback={<p role="status">{t('Caricamento inseguimenti…')}</p>}><ChaseDialog onClose={() => setChases(false)} /></Suspense>}
    </div>
  )
}

export function CountdownEditor({ draft, onClose }: { draft?: Draft; onClose: () => void }) {
  const { addCountdown, updateCountdown } = useStore.getState()
  const [initial] = useState<Draft>(() => draft ?? emptyDraft())
  const [d, setD] = useState<Draft>(initial)
  const set = (patch: Partial<Draft>) => setD({ ...d, ...patch })

  function generateBeats() {
    const threat = d.name || t('la minaccia')
    const beats: Record<number, string> = {}
    const n = Math.max(1, d.start)
    for (let v = n; v >= 0; v--) {
      // distribuisce i modelli lungo il conto alla rovescia, dall'inizio alla fine
      const idx = Math.round(((n - v) / n) * (THREAT_BEAT_TEMPLATES.length - 1))
      beats[v] = THREAT_BEAT_TEMPLATES[idx].replace('{t}', threat)
    }
    set({ beats })
  }

  function save() {
    const clean = { ...d, current: Math.min(d.current, d.start), name: d.name || t('Conto alla rovescia') }
    if (d.id) updateCountdown(d.id, clean)
    else addCountdown(clean)
    onClose()
  }

  return (
    <Modal title={d.id ? t('Modifica conto alla rovescia') : t('Nuovo conto alla rovescia')} onClose={onClose} wide dirty={d !== initial}>
      <div className="fields">
        <Field label={t('Nome')}>
          <input autoFocus value={d.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <NumberField label={t('Valore iniziale')} value={d.start} min={1} onChange={(n) => set({ start: Math.max(1, n), current: d.id ? d.current : Math.max(1, n) })} />
        {d.id && <NumberField label={t('Valore attuale')} value={d.current} min={0} onChange={(n) => set({ current: Math.max(0, n) })} />}
        <Field label={t('Andamento')}>
          <select value={d.mode} onChange={(e) => set({ mode: e.target.value as CountdownMode })}>
            <option value="standard">{t('Standard (scatta una volta)')}</option>
            <option value="loop">{t('Ciclico (riparte)')}</option>
            <option value="increasing">{t('Crescente (+1 a ogni giro)')}</option>
            <option value="decreasing">{t('Decrescente (−1 a ogni giro)')}</option>
          </select>
        </Field>
        <Field label={t('Tipo dinamico')}>
          <select value={d.kind} onChange={(e) => set({ kind: e.target.value as CountdownKind })}>
            <option value="normal">{t('Normale (−1 per evento)')}</option>
            <option value="progress">{t('Progresso (avanza coi successi)')}</option>
            <option value="consequence">{t('Conseguenza (avanza coi fallimenti)')}</option>
          </select>
        </Field>
      </div>
      <label>
        <input type="checkbox" checked={d.longTerm} onChange={(e) => set({ longTerm: e.target.checked })} />{' '}{t('A lungo termine (avanza durante i riposi)')}
      </label>
      <Field label={t('Cosa succede quando scatta')}>
        <input value={d.trigger} onChange={(e) => set({ trigger: e.target.value })} />
      </Field>
      <div className="row between">
        <h4>{t('Beat lungo il percorso')}</h4>
        <button className="small" onClick={generateBeats}>
          {t('Genera beat di esempio')}
        </button>
      </div>
      <small className="muted">{t('Scrivi cosa accade quando il conto alla rovescia raggiunge ciascun valore: alterna mosse morbide e dure, e segna i momenti in cui la notizia può arrivare ai PG.')}</small>
      <div className="stack tight">
        {Array.from({ length: d.start + 1 }, (_, i) => d.start - i).map((v) => (
          <div key={v} className="row">
            <span className="tag" style={{ minWidth: '2.5rem', justifyContent: 'center' }}>
              {v}
            </span>
            <input className="grow" aria-label={t('Evento al valore {v}', { v })} value={d.beats[v] ?? ''} onChange={(e) => set({ beats: { ...d.beats, [v]: e.target.value } })} />
          </div>
        ))}
      </div>
      <div className="row">
        <button className="primary" onClick={save}>
          {t('Salva')}
        </button>
        <button onClick={onClose}>{t('Annulla')}</button>
      </div>
    </Modal>
  )
}
