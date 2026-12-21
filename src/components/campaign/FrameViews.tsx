import { useState } from 'react'
import { FRAME_SECTIONS, presetFor } from '../../rules/campaign.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { CampaignFrame, FrameSectionKey } from '../../types.ts'
import { Field, Modal, NumberField } from '../common.tsx'
import { RichText } from '../RichText.tsx'
import { confirmDialog } from '../ui/dialogStore.ts'
import { t } from '../../i18n/i18n.ts'

export function Complexity({ value }: { value: number }) {
  return (
    <span className="tag" title={t('Complessità: quanto è impegnativo da condurre (1–4)')}>
      {t('Complessità')}{' '}<span className="dots">{'●'.repeat(value)}{'○'.repeat(Math.max(0, 4 - value))}</span>
    </span>
  )
}

export function FrameTags({ frame }: { frame: CampaignFrame }) {
  return (
    <div className="stack tight">
      {frame.toneFeel.length > 0 && (
        <div className="row tight">
          <small className="muted">{t('Tono:')}</small>
          {frame.toneFeel.map((item) => (
            <span key={item} className="tag hope wrap">
              {item}
            </span>
          ))}
        </div>
      )}
      {frame.themes.length > 0 && (
        <div className="row tight">
          <small className="muted">{t('Temi:')}</small>
          {frame.themes.map((item) => (
            <span key={item} className="tag fear wrap">
              {item}
            </span>
          ))}
        </div>
      )}
      {frame.touchstones.length > 0 && (
        <small className="muted">{t('Ispirazioni: {join}', { join: frame.touchstones.join(', ') })}</small>
      )}
    </div>
  )
}

/** Lettura del frame, una sezione alla volta */
export function FrameReader({ frame }: { frame: CampaignFrame }) {
  const available = FRAME_SECTIONS.filter((s) => frame.sections[s.key])
  const [section, setSection] = useState<FrameSectionKey>(available[0]?.key ?? 'pitch')
  return (
    <div className="stack">
      <div className="row tight">
        {available.map((s) => (
          <button key={s.key} className={`small ${section === s.key ? 'active' : ''}`} onClick={() => setSection(s.key)}>
            {s.label}
          </button>
        ))}
      </div>
      <div className="panel reading">
        {frame.sections[section] ? <RichText text={frame.sections[section]!} /> : <p className="muted">{t('Sezione vuota.')}</p>}
      </div>
    </div>
  )
}

export function FrameLibrary({ onRead, onEdit, onAdopted }: { onRead: (f: CampaignFrame) => void; onEdit: (f: CampaignFrame) => void; onAdopted?: () => void }) {
  const frames = useStore((s) => s.campaignFrames)
  const current = useStore((s) => s.campaign.frame)
  const [adopting, setAdopting] = useState<CampaignFrame | null>(null)
  return (
    <div className="grid cols-3">
      {frames.map((f) => (
        <div key={f.id} className={`card ${current?.id === f.id ? 'selected' : ''}`}>
          <div className="row between">
            <h3>{f.name}</h3>
            <Complexity value={f.complexity} />
          </div>
          <small className="muted">{f.tagline}</small>
          {f.designers && <small className="muted">{t('di {designers}', { designers: f.designers })}</small>}
          <FrameTags frame={f} />
          <div className="row tight">
            <button className="small" onClick={() => onRead(f)}>
              {t('Leggi')}
            </button>
            {current?.id === f.id ? (
              <span className="tag ok">{t('in uso')}</span>
            ) : (
              <button className="small primary" onClick={() => setAdopting(f)}>
                {t('Usa per la campagna')}
              </button>
            )}
            <button className="small ghost right" onClick={() => onEdit(f)}>
              {f.source === 'custom' ? t('Modifica') : t('Copia e modifica')}
            </button>
          </div>
        </div>
      ))}
      {adopting && <AdoptModal frame={adopting} onClose={() => setAdopting(null)} onAdopted={onAdopted} />}
    </div>
  )
}

function AdoptModal({ frame, onClose, onAdopted }: { frame: CampaignFrame; onClose: () => void; onAdopted?: () => void }) {
  const adoptFrame = useStore((s) => s.adoptFrame)
  const preset = presetFor(frame.id)
  const [withPreset, setWithPreset] = useState(true)
  return (
    <Modal title={t('Usa "{name}"', { name: frame.name })} onClose={onClose}>
      <p>{t('Il modello diventa la cornice della campagna: presentazione, principi e domande della sessione zero compaiono nelle schede Campagna e Sessione.')}</p>
      {preset && (
        <label>
          <input type="checkbox" checked={withPreset} onChange={(e) => setWithPreset(e.target.checked)} />{' '}{t('Aggiungi gli strumenti del modello: {description}', { description: preset.description })}
        </label>
      )}
      <div className="row">
        <button
          className="primary"
          onClick={() => {
            adoptFrame(frame, withPreset)
            onClose()
            onAdopted?.()
          }}
        >
          {t('Conferma')}
        </button>
        <button onClick={onClose}>{t('Annulla')}</button>
      </div>
    </Modal>
  )
}

export function FrameEditor({ initial, onClose }: { initial: CampaignFrame; onClose: () => void }) {
  const { upsertFrame, removeFrame } = useStore.getState()
  const [f, setF] = useState<CampaignFrame>(initial)
  const [lists, setLists] = useState({
    toneFeel: initial.toneFeel.join(', '),
    themes: initial.themes.join(', '),
    touchstones: initial.touchstones.join(', '),
    questions: initial.sessionZeroQuestions.join('\n'),
  })
  const set = (patch: Partial<CampaignFrame>) => setF({ ...f, ...patch })
  const split = (s: string, sep: RegExp) => s.split(sep).map((x) => x.trim()).filter(Boolean)

  function save() {
    upsertFrame({
      ...f,
      id: initial.source === 'import' ? uid('frame') : f.id,
      toneFeel: split(lists.toneFeel, /,/),
      themes: split(lists.themes, /,/),
      touchstones: split(lists.touchstones, /,/),
      sessionZeroQuestions: split(lists.questions, /\n/),
      source: 'custom',
    })
    onClose()
  }

  return (
    <Modal title={f.source === 'import' ? t('Copia di {name}', { name: initial.name }) : t('Modello di campagna personalizzato')} onClose={onClose} wide>
      <div className="fields">
        <Field label={t('Nome')}>
          <input value={f.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <NumberField label={t('Complessità (1–4)')} value={f.complexity} min={1} max={4} onChange={(n) => set({ complexity: Math.min(4, Math.max(1, n)) })} />
      </div>
      <Field label={t('Sottotitolo (l\'idea in una frase)')}>
        <input value={f.tagline} onChange={(e) => set({ tagline: e.target.value })} />
      </Field>
      <div className="fields">
        <Field label={t('Tono (separati da virgola)')}>
          <input value={lists.toneFeel} onChange={(e) => setLists({ ...lists, toneFeel: e.target.value })} />
        </Field>
        <Field label={t('Temi')}>
          <input value={lists.themes} onChange={(e) => setLists({ ...lists, themes: e.target.value })} />
        </Field>
        <Field label={t('Ispirazioni (libri, film, giochi)')}>
          <input value={lists.touchstones} onChange={(e) => setLists({ ...lists, touchstones: e.target.value })} />
        </Field>
      </div>
      <small className="muted">{t('Nelle sezioni: riga vuota tra i paragrafi, "## " per un titolo, "### " per un sottotitolo, "• " per un elenco.')}</small>
      {FRAME_SECTIONS.map((s) => (
        <Field key={s.key} label={s.label}>
          <textarea rows={s.key === 'pitch' ? 3 : 4} value={f.sections[s.key] ?? ''} onChange={(e) => set({ sections: { ...f.sections, [s.key]: e.target.value } })} />
        </Field>
      ))}
      <Field label={t('Domande della sessione zero (una per riga)')}>
        <textarea rows={5} value={lists.questions} onChange={(e) => setLists({ ...lists, questions: e.target.value })} />
      </Field>
      <div className="row">
        <button className="primary" onClick={save} disabled={!f.name.trim()}>
          {t('Salva')}
        </button>
        <button onClick={onClose}>{t('Annulla')}</button>
        {initial.source === 'custom' && (
          <button
            className="danger right"
            onClick={async () => {
              if ((await confirmDialog({ title: t('Eliminare «{name}»?', { name: f.name }), confirmLabel: t('Elimina'), danger: true }))) {
                removeFrame(f.id)
                onClose()
              }
            }}
          >
            {t('Elimina')}
          </button>
        )}
      </div>
    </Modal>
  )
}
