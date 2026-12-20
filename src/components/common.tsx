import { useCallback, useEffect, useId, useRef, useState, type FocusEvent as ReactFocusEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { CONDITIONS } from '../rules/constants.ts'
import type { Condition, Feature } from '../types.ts'
import { confirmDialog } from './ui/dialogStore.ts'
import { isTopLayer, useDialogLayer } from './ui/layers.ts'
import { Icon } from './ui/Icon.tsx'
import { t } from '../i18n/i18n.ts'
import { conditionHint, conditionLabel } from '../i18n/labels.ts'

export function Pips({
  max,
  filled,
  kind,
  onSet,
  disabledFrom,
  round,
  big,
  title,
}: {
  max: number
  filled: number
  kind: 'hp' | 'stress' | 'armor' | 'hope' | 'fear'
  /** Riceve il nuovo valore: clic su una casella piena la svuota fino a lì */
  onSet?: (value: number) => void
  /** Caselle da questo indice in poi sono inutilizzabili (cicatrici) */
  disabledFrom?: number
  round?: boolean
  big?: boolean
  title?: string
}) {
  const [focused, setFocused] = useState<number | null>(null)
  const usable = Array.from({ length: max }, (_, i) => i).filter((i) => onSet && (disabledFrom === undefined || i < disabledFrom))
  // un solo Tab per tracciato: entra sulla casella col focus o sull'ultima segnata, le frecce scorrono le altre
  const stop = focused ?? usable.filter((i) => i < Math.max(filled, 1)).at(-1) ?? usable[0]
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    // + e − segnano o liberano una casella senza passare dai pulsanti accanto al tracciato
    if ((e.key === '+' || e.key === '-') && onSet) {
      e.preventDefault()
      const next = filled + (e.key === '+' ? 1 : -1)
      if (next >= 0 && next <= (disabledFrom ?? max)) onSet(next)
      return
    }
    const at = usable.indexOf(focused ?? -1)
    const to = at < 0 ? undefined : ({ ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: usable.length - 1 } as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    e.currentTarget.querySelectorAll<HTMLButtonElement>('button.pip')[usable[Math.max(0, Math.min(usable.length - 1, to))]]?.focus()
  }
  return (
    <div
      className="pips"
      title={title}
      role="group"
      aria-label={title ?? kind}
      aria-keyshortcuts={onSet ? '+ -' : undefined}
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(null)
      }}
    >
      {Array.from({ length: max }, (_, i) => {
        const isFilled = i < filled
        const scar = disabledFrom !== undefined && i >= disabledFrom
        return (
          <button
            key={i}
            type="button"
            aria-label={`${title ?? kind} ${i + 1}`}
            aria-pressed={isFilled}
            className={`pip k-${kind} ${isFilled ? 'filled' : ''} ${round ? 'round' : ''} ${big ? 'big' : ''} ${scar ? 'scar' : ''}`}
            disabled={!onSet || scar}
            tabIndex={i === stop ? 0 : -1}
            onFocus={() => setFocused(i)}
            onClick={() => onSet?.(isFilled && i === filled - 1 ? i : i + 1)}
          />
        )
      })}
    </div>
  )
}

export function Track({
  label,
  max,
  filled,
  kind,
  onChange,
  disabledFrom,
  round,
}: {
  label: string
  max: number
  filled: number
  kind: 'hp' | 'stress' | 'armor' | 'hope'
  onChange?: (delta: number) => void
  disabledFrom?: number
  round?: boolean
}) {
  return (
    <div className={`track resource-track resource-track-${kind}`}>
      <span className="track-label">
        <Icon name={`resource-${kind}`} /> <span>{label} <b>{filled}</b>/{disabledFrom ?? max}</span>
      </span>
      <div className="track-controls">
        {onChange && (
          // fuori dal Tab: da tastiera le caselle accettano + e −, così ogni tracciato resta una sola tappa
          <button className="small ghost" tabIndex={-1} onClick={() => onChange(-1)} disabled={filled <= 0} aria-label={t('{label} meno', { label })}>
            −
          </button>
        )}
        <Pips max={max} filled={filled} kind={kind} round={round} disabledFrom={disabledFrom} title={label} onSet={onChange ? (v) => onChange(v - filled) : undefined} />
        {onChange && (
          <button className="small ghost" tabIndex={-1} onClick={() => onChange(1)} disabled={filled >= (disabledFrom ?? max)} aria-label={t('{label} più', { label })}>
            +
          </button>
        )}
      </div>
    </div>
  )
}

export function Modal({
  title,
  onClose,
  children,
  wide,
  dirty,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  /** Modifiche non salvate: Esc e ✕ chiedono conferma, il clic sullo sfondo non chiude */
  dirty?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const layer = useDialogLayer(ref)
  const titleId = useId()
  const requestClose = useCallback(async () => {
    if (dirty) {
      const ok = await confirmDialog({
        title: t('Chiudere senza salvare?'),
        message: t('Le modifiche fatte in questa finestra andranno perse.'),
        confirmLabel: t('Chiudi senza salvare'),
        cancelLabel: t('Continua'),
        danger: true,
      })
      if (!ok) return
    }
    onClose()
  }, [dirty, onClose])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopLayer(layer)) void requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [layer, requestClose])
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !dirty && onClose()}>
      <div ref={ref} className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="row between">
          <h3 id={titleId}>{title}</h3>
          <button className="ghost" onClick={() => void requestClose()} aria-label={t('Chiudi')}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className="field" style={wide ? { gridColumn: '1 / -1' } : undefined}>
      <span>{label}</span>
      {children}
    </label>
  )
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  min?: number
  max?: number
}) {
  const [editing, setEditing] = useState<{ value: number; draft: string | null }>({ value, draft: null })
  const currentValue = Object.is(editing.value, value)
  if (!currentValue) setEditing({ value, draft: null })
  const draft = currentValue ? editing.draft : null
  const setDraft = (text: string | null) => setEditing({ value, draft: text })
  return (
    <Field label={label}>
      <input
        type="number"
        value={draft ?? (Number.isFinite(value) ? value : '')}
        min={min}
        max={max}
        onChange={(e) => {
          const n = parseInt(e.target.value, 10)
          // Un segno isolato ha value vuoto nei campi numerici: non sostituirlo durante la digitazione.
          if (Number.isNaN(n)) setDraft(e.target.value)
          else { setDraft(null); onChange(n) }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && draft !== null) { setDraft(null); onChange(0) }
        }}
        onBlur={() => {
          if (draft !== null) { setDraft(null); onChange(0) }
        }}
      />
    </Field>
  )
}

export function ConditionTags({ active, onToggle, showAll }: { active: Condition[]; onToggle?: (c: Condition) => void; showAll?: boolean }) {
  const [focused, setFocused] = useState<number | null>(null)
  const list = showAll || onToggle ? CONDITIONS : CONDITIONS.filter((c) => active.includes(c.key))
  if (list.length === 0) return null
  // come i tracciati: un solo Tab per il gruppo, le frecce scorrono le condizioni
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const to = focused === null ? undefined : ({ ArrowRight: focused + 1, ArrowDown: focused + 1, ArrowLeft: focused - 1, ArrowUp: focused - 1, Home: 0, End: list.length - 1 } as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    e.currentTarget.querySelectorAll<HTMLElement>('.tag.cond')[Math.max(0, Math.min(list.length - 1, to))]?.focus()
  }
  return (
    <div
      className="row tight"
      {...(onToggle ? { role: 'group', 'aria-label': t('Condizioni'), onKeyDown, onBlur: (e: ReactFocusEvent<HTMLDivElement>) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(null) } } : {})}
    >
      {list.map((c, i) => (
        <span
          key={c.key}
          className={`tag cond ${active.includes(c.key) ? '' : 'off'}`}
          title={conditionHint(c.key)}
          role={onToggle ? 'button' : undefined}
          tabIndex={onToggle ? (i === (focused ?? 0) ? 0 : -1) : undefined}
          aria-pressed={onToggle ? active.includes(c.key) : undefined}
          onFocus={onToggle ? () => setFocused(i) : undefined}
          onKeyDown={onToggle ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(c.key) } } : undefined}
          onClick={() => onToggle?.(c.key)}
        >
          {conditionLabel(c.key)}
        </span>
      ))}
    </div>
  )
}

const KIND_IT: Record<Feature['kind'], string> = { Passive: 'Passiva', Action: 'Azione', Reaction: 'Reazione' }

export function FeatureList({ features, onUseFear }: { features: Feature[]; onUseFear?: (f: Feature) => void }) {
  if (features.length === 0) return <p className="muted">{t('Nessuna caratteristica.')}</p>
  return (
    <div className="stack tight">
      {features.map((f, i) => (
        <div key={i} className={`feature ${f.kind}`}>
          <div className="row tight">
            <span className="fname">{f.name}</span>
            <span className="tag">{KIND_IT[f.kind]}</span>
            {f.fearCost ? <span className="tag fear">{t('{fearCost} Paura', { fearCost: f.fearCost })}</span> : null}
            {onUseFear && f.fearCost ? (
              <button className="small fear right" onClick={() => onUseFear(f)}>
                {t('Usa (−{fearCost}', { fearCost: f.fearCost })})
              </button>
            ) : null}
          </div>
          {f.text && <p>{f.text}</p>}
          {f.prompts && <p className="prompts">{f.prompts}</p>}
        </div>
      ))}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}
