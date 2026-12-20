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
        <span>Titolo dell’avventura</span>
        <CommitInput label="Titolo dell’avventura" value={adventure.title} onCommit={(title) => apply({ ...adventure, title })} />
      </label>
      <label>
        <input type="checkbox" checked={adventure.shareable} onChange={(e) => apply({ ...adventure, shareable: e.target.checked })} /> Può uscire dal browser (backup completo ed esportazione)
      </label>
      <small className="muted">Le correzioni valgono per tutte le campagne che usano quest’avventura. Finché resti in modifica puoi annullarle una per una.</small>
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
    const title = await promptDialog({ title: 'Nuova scena da questo paragrafo', label: 'Titolo della nuova scena', defaultValue: 'Nuova scena', confirmLabel: 'Dividi' })
    if (!title?.trim()) return
    const id = uid('scene')
    apply(splitScene(adventure, scene.id, index, title.trim(), id))
    onSelect(id)
  }

  async function merge() {
    if (!next) return
    const ok = await confirmDialog({
      title: `Unire «${scene.title}» e «${next.title}»?`,
      message: `Testo, difficoltà, conti alla rovescia e collegamenti di «${next.title}» passano in questa scena; anche avanzamento e appunti si uniscono.`,
      confirmLabel: 'Unisci',
    })
    if (!ok) return
    const merged = mergeWithNext(adventure, scene.id)
    if (merged) apply(merged.adventure, remapProgress(link, merged.removedId, scene.id))
  }

  async function remove() {
    const ok = await confirmDialog({
      title: `Eliminare «${scene.title}»?`,
      message: 'Il testo della scena e i suoi appunti in questa campagna spariscono. Finché resti in modifica puoi annullare.',
      confirmLabel: 'Elimina',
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
    <section className="panel stack reading scene-editor" aria-label={`Modifica di ${scene.title}`}>
      <small className="muted">{partTitle}</small>
      <CommitInput label="Titolo della scena" className="scene-title-input" value={scene.title} onCommit={(t) => apply(renameScene(adventure, scene.id, t))} />

      <h4>Da leggere ai giocatori</h4>
      {scene.readAloud.length === 0 && <small className="muted">Nessun testo da leggere: sposta qui un paragrafo delle note con «↑ Da leggere».</small>}
      {scene.readAloud.map((p, i) => (
        <div key={`r${i}`} className="edit-paragraph read-aloud">
          <AdventureText text={p} />
          <button className="small" onClick={() => apply(readAloudToGm(adventure, scene.id, i))} aria-label={`Sposta il paragrafo ${i + 1} da leggere nelle note del GM`}>
            ↓ Note del GM
          </button>
        </div>
      ))}

      <h4>Note del GM</h4>
      {gm.length === 0 && <small className="muted">Nessuna nota.</small>}
      {gm.map((p, i) => (
        <div key={`g${i}`} className="edit-paragraph">
          <AdventureText text={p} />
          <span className="row tight">
            <button className="small" onClick={() => apply(gmToReadAloud(adventure, scene.id, i))} aria-label={`Sposta la nota ${i + 1} nel testo da leggere`}>
              ↑ Da leggere
            </button>
            {i > 0 && (
              <button className="small" onClick={() => void split(i)} aria-label={`Nuova scena dalla nota ${i + 1}`}>
                <Icon name="scissors" /> Nuova scena da qui
              </button>
            )}
            <MoveToList label={`Sposta la nota ${i + 1} in un elenco dell’avventura`} onMove={(to) => apply(gmParagraphToEntry(adventure, scene.id, i, to, uid('entry')))} />
          </span>
        </div>
      ))}

      <SceneEnvironmentEditor key={`${scene.id}:${scene.encounter?.environmentId ?? scene.environmentId ?? ''}`} adventure={adventure} scene={scene} apply={apply} />
      {bestiary.adversaries.length > 0 && (
        <fieldset className="plain stack tight">
          <legend>Avversari della scena</legend>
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
        <button disabled={!next} onClick={() => void merge()} title={next ? undefined : 'È l’ultima scena della parte'}>
          Unisci con la successiva{next ? ` («${next.title}»)` : ''}
        </button>
        <button className="danger" onClick={() => void remove()}>
          Elimina la scena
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
      <option value="">Sposta in…</option>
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
            <CommitInput label="Nome" placeholder="Nome" value={e.name} onCommit={(name) => apply(renameEntry(adventure, list, e.id, { name, tag: e.tag }))} />
            <CommitInput label={`Ruolo di ${e.name || 'questa voce'}`} placeholder="Ruolo" allowEmpty value={e.tag} onCommit={(tag) => apply(renameEntry(adventure, list, e.id, { name: e.name, tag }))} />
            <MoveToList label={`Sposta ${e.name || 'questa voce'} in un altro elenco`} except={list} onMove={(to) => apply(moveEntry(adventure, list, to, e.id))} />
          </div>
          <AdventureText text={e.text} />
        </article>
      ))}
    </section>
  )
}
