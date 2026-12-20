import { useId, useRef, useState, type TextareaHTMLAttributes } from 'react'
import { ADVERSARY_TYPE_INFO } from '../../rules/constants.ts'
import { activeMention, findMentions, insertMention, MENTION_KIND_LABEL, suggestMentions, type MentionTarget } from '../../rules/mentions.ts'
import { useMentionTargets } from './useMentionTargets.ts'
import { navigate } from '../../router.ts'
import { useStore } from '../../store/useStore.ts'
import { attackLabel, thresholdsLabel } from '../../utils.ts'
import { openCampaignTab } from '../../views/campaignTab.ts'
import { classInfo } from '../../rules/classes.ts'
import { t } from '../../i18n/i18n.ts'

type TextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'>

/**
 * Area di testo con le @-menzioni: scrivendo «@» compaiono PG, PNG, luoghi, avversari e scontri;
 * sotto, i citati diventano collegamenti a una scheda breve.
 */
export function MentionTextarea({ value, onChange, ...props }: TextareaProps & { value: string; onChange: (value: string) => void }) {
  const targets = useMentionTargets()
  const ref = useRef<HTMLTextAreaElement>(null)
  const listId = useId()
  const [caret, setCaret] = useState<number | null>(null)
  const [active, setActive] = useState(0)
  const [closed, setClosed] = useState(false)
  const mention = caret !== null && !closed ? activeMention(value, caret) : null
  const suggestions = mention ? suggestMentions(mention.query, targets) : []
  const open = suggestions.length > 0

  const choose = (candidate: MentionTarget) => {
    if (!mention || caret === null) return
    const next = insertMention(value, mention.start, caret, candidate.name)
    onChange(next.text)
    setCaret(next.caret)
    requestAnimationFrame(() => {
      ref.current?.focus()
      ref.current?.setSelectionRange(next.caret, next.caret)
    })
  }

  return (
    <div className="mention-box">
      <textarea
        {...props}
        ref={ref}
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${Math.min(active, suggestions.length - 1)}` : undefined}
        onChange={(e) => {
          onChange(e.target.value)
          setCaret(e.target.selectionStart)
          setActive(0)
          setClosed(false)
        }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onBlur={() => setTimeout(() => setCaret(null), 150)}
        onKeyDown={(e) => {
          if (!open) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : suggestions.length - 1)) % suggestions.length)
          } else if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault()
            choose(suggestions[Math.min(active, suggestions.length - 1)])
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            setClosed(true)
          }
        }}
      />
      {open && (
        <ul className="mention-list" role="listbox" id={listId} aria-label={t('Da citare')}>
          {suggestions.map((candidate, i) => (
            <li
              key={`${candidate.kind}:${candidate.id}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === Math.min(active, suggestions.length - 1)}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(candidate)
              }}
            >
              <span className="tag">{MENTION_KIND_LABEL[candidate.kind]}</span> {candidate.name}
            </li>
          ))}
        </ul>
      )}
      <MentionLinks text={value} targets={targets} />
      {targets.length > 0 && !value.includes('@') && <small className="muted mention-hint">{t('Scrivi @ per citare PG, PNG, luoghi, avversari o scontri.')}</small>}
    </div>
  )
}

/** I citati nel testo, come collegamenti che aprono una scheda breve */
export function MentionLinks({ text, targets }: { text: string; targets?: MentionTarget[] }) {
  const all = useMentionTargets()
  const found = findMentions(text, targets ?? all)
  const [openKey, setOpenKey] = useState<string | null>(null)
  if (!found.length) return null
  const opened = found.find((candidate) => `${candidate.kind}:${candidate.id}` === openKey)
  return (
    <div className="stack tight">
      <div className="row tight mention-links" aria-label={t('Citati nelle note')}>
        {found.map((candidate) => {
          const key = `${candidate.kind}:${candidate.id}`
          return (
            <button key={key} type="button" className={`small ghost mention-chip ${openKey === key ? 'active' : ''}`} aria-expanded={openKey === key} onClick={() => setOpenKey(openKey === key ? null : key)}>
              @{candidate.name}
            </button>
          )
        })}
      </div>
      {opened && <MentionCard target={opened} />}
    </div>
  )
}

/** Scheda breve di un citato, con il collegamento alla sua sezione */
export function MentionCard({ target }: { target: MentionTarget }) {
  const pc = useStore((s) => (target.kind === 'pc' ? s.pcs.find((p) => p.id === target.id) : undefined))
  const npc = useStore((s) => (target.kind === 'npc' ? s.campaign.npcs?.find((n) => n.id === target.id) : undefined))
  const pin = useStore((s) => (target.kind === 'place' ? s.campaign.pins.find((p) => p.id === target.id) : undefined))
  const adversary = useStore((s) => (target.kind === 'adversary' ? s.adversaries.find((a) => a.id === target.id) : undefined))
  const encounter = useStore((s) => (target.kind === 'encounter' ? s.encounters.find((e) => e.id === target.id) : undefined))

  let lines: string[] = []
  let open: { label: string; run: () => void } | null = null
  if (pc) {
    lines = [t('{name} di livello {level}', { name: classInfo(pc.classId)?.name ?? 'PG', level: pc.level }), t('PF segnati {hpMarked}/{hpMax} · Stress segnato {stressMarked}/{stressMax} · Speranza {hope}', { hpMarked: pc.hpMarked, hpMax: pc.hpMax, stressMarked: pc.stressMarked, stressMax: pc.stressMax, hope: pc.hope })]
    open = { label: t('Apri la scheda'), run: () => navigate({ view: 'party', id: pc.id }) }
  } else if (npc) {
    lines = [npc.description, npc.motivation && t('Vuole: {motivation}', { motivation: npc.motivation }), npc.difficulty !== null ? t('Difficoltà {difficulty}', { difficulty: npc.difficulty }) : '', npc.ally ? t('Alleato del gruppo') : ''].filter(Boolean)
    open = { label: t('Apri i PNG'), run: () => openCampaignTab('npcs') }
  } else if (pin) {
    lines = [pin.note, pin.revealed === false ? t('Nascosto ai giocatori') : t('Visibile ai giocatori')].filter(Boolean)
    open = { label: t('Apri la mappa'), run: () => openCampaignTab('map') }
  } else if (adversary) {
    lines = [
      t('Rango {tier} · {name} · Difficoltà {difficulty}', { tier: adversary.tier, name: ADVERSARY_TYPE_INFO[adversary.type]?.name ?? adversary.type, difficulty: adversary.difficulty }),
      t('Soglie {thresholdsLabel} · PF {hp} · Stress {stress} · Attacco {attackLabel} · {damage}', { thresholdsLabel: thresholdsLabel(adversary.major, adversary.severe), hp: adversary.hp, stress: adversary.stress, attackLabel: attackLabel(adversary), damage: adversary.damage }),
    ]
    open = { label: t('Apri il compendio'), run: () => navigate({ view: 'bestiary' }) }
  } else if (encounter) {
    const count = encounter.entries.reduce((sum, e) => sum + e.count, 0)
    lines = [t('{count} avversari previsti per {pcCount} PG', { count, pcCount: encounter.pcCount }), encounter.notes].filter(Boolean)
    open = { label: t('Prepara scontro'), run: () => navigate({ view: 'encounters' }) }
  } else lines = [t('Non c’è più: è stato tolto o rinominato.')]

  return (
    <div className="mention-card callout">
      <div className="row between">
        <b>
          {target.name} <small className="muted">· {MENTION_KIND_LABEL[target.kind]}</small>
        </b>
        {open && (
          <button type="button" className="small" onClick={open.run}>
            {open.label}
          </button>
        )}
      </div>
      {lines.map((l, i) => (
        <small key={i} className="mention-line">
          {l}
        </small>
      ))}
    </div>
  )
}
