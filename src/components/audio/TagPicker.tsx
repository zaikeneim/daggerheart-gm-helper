import { useId, useState } from 'react'
import { normalizeTag, suggestTags } from '../../audio/atmosphere.ts'
import { Icon } from '../ui/Icon.tsx'

/**
 * Etichette come gettoni: si scelgono dai suggerimenti mentre si scrive, si tolgono con ✕
 * e se non esistono si creano (Invio o virgola).
 */
export function TagPicker({ value, vocabulary, onChange, label }: { value: string[]; vocabulary: string[]; onChange: (tags: string[]) => void; label: string }) {
  const [typed, setTyped] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = useId()
  const clean = normalizeTag(typed)
  const suggestions = suggestTags(vocabulary, typed, value)
  const isNew = !!clean && !vocabulary.includes(clean) && !value.includes(clean)
  // le scelte del menu: i suggerimenti e, per un'etichetta che non c'è, «Crea»
  const options = [...suggestions.map((t) => ({ tag: t, create: false })), ...(isNew ? [{ tag: clean, create: true }] : [])]

  const add = (tag: string) => {
    const t = normalizeTag(tag)
    if (t && !value.includes(t)) onChange([...value, t])
    setTyped('')
    setActive(0)
  }
  const remove = (tag: string) => onChange(value.filter((t) => t !== tag))

  return (
    <div className="tag-picker">
      {value.map((t) => (
        <span key={t} className="tag tag-chip">
          {t}
          <button type="button" className="ghost" onClick={() => remove(t)} aria-label={`Togli l’etichetta ${t}`}>
            <Icon name="close" />
          </button>
        </span>
      ))}
      <div className="tag-picker-input">
        <input
          value={typed}
          placeholder={value.length ? 'aggiungi…' : 'etichette: taverna, notte…'}
          aria-label={label}
          role="combobox"
          aria-expanded={open && options.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          onFocus={() => setOpen(true)}
          onBlur={() => {
            // uscendo si conferma solo un'etichetta che esiste già: quelle nuove si creano con Invio o «Crea»
            if (clean && vocabulary.includes(clean)) add(clean)
            setOpen(false)
          }}
          onChange={(e) => {
            const v = e.target.value
            // la virgola conferma come Invio
            if (v.includes(',')) {
              v.split(',').slice(0, -1).forEach(add)
              setTyped(v.split(',').pop() ?? '')
            } else setTyped(v)
            setActive(0)
            setOpen(true)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && options.length) {
              e.preventDefault()
              setActive((a) => (a + 1) % options.length)
            } else if (e.key === 'ArrowUp' && options.length) {
              e.preventDefault()
              setActive((a) => (a - 1 + options.length) % options.length)
            } else if (e.key === 'Enter') {
              e.preventDefault()
              const pick = clean && options[active] ? options[active].tag : clean
              if (pick) add(pick)
            } else if (e.key === 'Backspace' && !typed && value.length) {
              remove(value[value.length - 1])
            } else if (e.key === 'Escape' && open) {
              e.stopPropagation()
              setOpen(false)
            }
          }}
        />
        {open && options.length > 0 && (
          <ul id={listId} role="listbox" className="tag-suggestions">
            {options.map((o, i) => (
              <li
                key={`${o.create}-${o.tag}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'active' : ''}
                // mousedown: arriva prima del blur del campo
                onMouseDown={(e) => {
                  e.preventDefault()
                  add(o.tag)
                }}
              >
                {o.create ? (
                  <>
                    Crea «<b>{o.tag}</b>»
                  </>
                ) : (
                  o.tag
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
