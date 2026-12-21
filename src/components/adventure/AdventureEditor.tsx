import { useState } from 'react'
import { deleteScene, gmParagraphs, gmToReadAloud, mergeWithNext, nextInPart, readAloudToGm, remapProgress, renameEntry, renameScene, setSceneLinks, splitScene, type EntryListKey } from '../../rules/adventureEdit.ts'
import { bestiaryFor, neighbourScene } from '../../rules/adventure.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { Adventure, AdventureEntry, AdventureScene, CampaignAdventure } from '../../types.ts'
import { confirmDialog, promptDialog } from '../ui/dialogStore.ts'
import { AdventureText } from './AdventureText.tsx'
import { Icon } from '../ui/Icon.tsx'
import { SceneEnvironmentEditor } from './SceneEnvironmentEditor.tsx'
import { ENTRY_LISTS, gmParagraphToEntry, moveEntry } from './adventureMoves.ts'
import { t } from '../../i18n/i18n.ts'

export type AdventureProgress = Pick<CampaignAdventure, 'currentSceneId' | 'playedSceneIds' | 'sceneNotes'>

/** Salva il documento corretto; con progress aggiorna anche avanzamento e appunti della campagna */
export type ApplyEdit = (next: Adventure, progress?: AdventureProgress) => void

/** Campo di testo che salva quando si esce o si preme Invio; Esc annulla */
export function CommitInput({
  value,
  onCommit,
  label,
  className,
  placeholder,
  allowEmpty,
}: {
  value: string
  onCommit: (value: string) => void
  label: string
  className?: string
  placeholder?: string
  allowEmpty?: boolean
}) {
  const [draft, setDraft] = useState(value)
  const [source, setSource] = useState(value)
  // il valore cambia da fuori (annulla, altra scena): si riparte da quello
  if (source !== value) {
    setSource(value)
    setDraft(value)
  }
  const commit = () => {
    const clean = draft.trim()
    if ((clean || allowEmpty) && clean !== value) onCommit(clean)
    else setDraft(value)
  }
  return (
    <input
      className={className}
      value={draft}
      aria-label={label}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape' && draft !== value) {
          e.stopPropagation()
          setDraft(value)
        }
      }}
    />
  )
}

/** Titolo e condivisione dell'avventura */
export function AdventureMetaEditor({ adventure, apply }: { adventure: Adventure; apply: ApplyEdit }) {
  return (
    <div className="panel stack tight">
      <label className="field">
        <span>{t('Titolo dell’avventura')}</span>
        <CommitInput label={t('Titolo dell’avventura')} value={adventure.title} onCommit={(title) => apply({ ...adventure, title })} />
      </label>
      <label>
        <input type="checkbox" checked={adventure.shareable} onChange={(e) => apply({ ...adventure, shareable: e.target.checked })} />{' '}{t('Può uscire dal browser (backup completo ed esportazione)')}
      </label>
      <small className="muted">{t('Le correzioni valgono per tutte le campagne che usano quest’avventura. Finché resti in modifica puoi annullarle una per una.')}</small>
    </div>
  )
}

/** Scena in modifica: titolo, paragrafi tra lettura e note, unione, divisione, collegamenti */
export function SceneEditor({
  adventure,
  link,
  scene,
  partTitle,
  onSelect,
  apply,
}: {
  adventure: Adventure
  link: CampaignAdventure
  scene: AdventureScene
  partTitle: string
  onSelect: (id: string | null) => void
  apply: ApplyEdit
}) {
  const adversaries = useStore((s) => s.adversaries)
  const environments = useStore((s) => s.environments)
  const bestiary = bestiaryFor(adventure, { adversaries, environments })
  const gm = gmParagraphs(scene)
  const next = nextInPart(adventure, scene.id)

  async function split(index: number) {
    const title = await promptDialog({ title: t('Nuova scena da questo paragrafo'), label: t('Titolo della nuova scena'), defaultValue: t('Nuova scena'), confirmLabel: t('Dividi') })
    if (!title?.trim()) return
    const id = uid('scene')
    apply(splitScene(adventure, scene.id, index, title.trim(), id))
    onSelect(id)
  }

  async function merge() {
    if (!next) return
    const ok = await confirmDialog({
      title: t('Unire «{title}» e «{title2}»?', { title: scene.title, title2: next.title }),
      message: t('Testo, difficoltà, conti alla rovescia e collegamenti di «{title}» passano in questa scena; anche avanzamento e appunti si uniscono.', { title: next.title }),
      confirmLabel: t('Unisci'),
    })
    if (!ok) return
    const merged = mergeWithNext(adventure, scene.id)
    if (merged) apply(merged.adventure, remapProgress(link, merged.removedId, scene.id))
  }

  async function remove() {
    const ok = await confirmDialog({
      title: t('Eliminare «{title}»?', { title: scene.title }),
      message: t('Il testo della scena e i suoi appunti in questa campagna spariscono. Finché resti in modifica puoi annullare.'),
      confirmLabel: t('Elimina'),
      danger: true,
    })
    if (!ok) return
    const neighbour = neighbourScene(adventure, scene.id, 1) ?? neighbourScene(adventure, scene.id, -1)
    apply(deleteScene(adventure, scene.id), remapProgress(link, scene.id, null))
    onSelect(neighbour?.id ?? null)
  }

  const linkAdversary = (id: string, on: boolean) =>
    apply(setSceneLinks(adventure, scene.id, { adversaryIds: on ? [...scene.adversaryIds, id] : scene.adversaryIds.filter((x) => x !== id), environmentId: scene.environmentId }))

  return (
    <section className="panel stack reading scene-editor" aria-label={t('Modifica di {title}', { title: scene.title })}>
      <small className="muted">{partTitle}</small>
      <CommitInput label={t('Titolo della scena')} className="scene-title-input" value={scene.title} onCommit={(item) => apply(renameScene(adventure, scene.id, item))} />

      <h4>{t('Da leggere ai giocatori')}</h4>
      {scene.readAloud.length === 0 && <small className="muted">{t('Nessun testo da leggere: sposta qui un paragrafo delle note con «↑ Da leggere».')}</small>}
      {scene.readAloud.map((p, i) => (
        <div key={`r${i}`} className="edit-paragraph read-aloud">
          <AdventureText text={p} />
          <button className="small" onClick={() => apply(readAloudToGm(adventure, scene.id, i))} aria-label={t('Sposta il paragrafo {n} da leggere nelle note del GM', { n: i + 1 })}>
            {t('↓ Note del GM')}
          </button>
        </div>
      ))}

      <h4>{t('Note del GM')}</h4>
      {gm.length === 0 && <small className="muted">{t('Nessuna nota.')}</small>}
      {gm.map((p, i) => (
        <div key={`g${i}`} className="edit-paragraph">
          <AdventureText text={p} />
          <span className="row tight">
            <button className="small" onClick={() => apply(gmToReadAloud(adventure, scene.id, i))} aria-label={t('Sposta la nota {n} nel testo da leggere', { n: i + 1 })}>
              {t('↑ Da leggere')}
            </button>
            {i > 0 && (
              <button className="small" onClick={() => void split(i)} aria-label={t('Nuova scena dalla nota {n}', { n: i + 1 })}>
                <Icon name="scissors" />{' '}{t('Nuova scena da qui')}
              </button>
            )}
            <MoveToList label={t('Sposta la nota {n} in un elenco dell’avventura', { n: i + 1 })} onMove={(to) => apply(gmParagraphToEntry(adventure, scene.id, i, to, uid('entry')))} />
          </span>
        </div>
      ))}

      <SceneEnvironmentEditor key={`${scene.id}:${scene.encounter?.environmentId ?? scene.environmentId ?? ''}`} adventure={adventure} scene={scene} apply={apply} />
      {bestiary.adversaries.length > 0 && (
        <fieldset className="plain stack tight">
          <legend>{t('Avversari della scena')}</legend>
          <div className="row tight">
            {bestiary.adversaries.map((a) => (
              <label key={a.id}>
                <input type="checkbox" checked={scene.adversaryIds.includes(a.id)} onChange={(e) => linkAdversary(a.id, e.target.checked)} /> {a.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="row tight">
        <button disabled={!next} onClick={() => void merge()} title={next ? undefined : t('È l’ultima scena della parte')}>
          {t('Unisci con la successiva')}{next ? t(' («{title}»)', { title: next.title }) : ''}
        </button>
        <button className="danger" onClick={() => void remove()}>
          {t('Elimina la scena')}
        </button>
      </div>
    </section>
  )
}

/** Voci di PNG, luoghi, fazioni…: nome e ruolo si correggono sul posto */
/** Menu «Sposta in…» verso gli elenchi dell'avventura (PNG, luoghi, appendice…) */
function MoveToList({ label, except, onMove }: { label: string; except?: EntryListKey; onMove: (to: EntryListKey) => void }) {
  return (
    <select
      value=""
      aria-label={label}
      onChange={(e) => {
        if (e.target.value) onMove(e.target.value as EntryListKey)
      }}
    >
      <option value="">{t('Sposta in…')}</option>
      {ENTRY_LISTS.filter((l) => l.key !== except).map((l) => (
        <option key={l.key} value={l.key}>
          {l.label}
        </option>
      ))}
    </select>
  )
}

export function EntryEditor({ adventure, list, entries, apply }: { adventure: Adventure; list: EntryListKey; entries: AdventureEntry[]; apply: ApplyEdit }) {
  return (
    <section className="stack">
      {entries.map((e) => (
        <article key={e.id} className="panel stack tight reading">
          <div className="row tight">
            <CommitInput label={t('Nome')} placeholder={t('Nome')} value={e.name} onCommit={(name) => apply(renameEntry(adventure, list, e.id, { name, tag: e.tag }))} />
            <CommitInput label={t('Ruolo di {name}', { name: e.name || t('questa voce') })} placeholder={t('Ruolo')} allowEmpty value={e.tag} onCommit={(tag) => apply(renameEntry(adventure, list, e.id, { name: e.name, tag }))} />
            <MoveToList label={t('Sposta {name} in un altro elenco', { name: e.name || t('questa voce') })} except={list} onMove={(to) => apply(moveEntry(adventure, list, to, e.id))} />
          </div>
          <AdventureText text={e.text} />
        </article>
      ))}
    </section>
  )
}
