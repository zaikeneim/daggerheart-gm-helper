import { useState } from 'react'
import type { AdventureDraft } from '../../import/adventure/structure.ts'
import { bestiaryFor, libraryEntryOf } from '../../rules/adventure.ts'
import { applyAdventureUpdate, matchScenes, mergeBestiary } from '../../rules/adventureUpdate.ts'
import { saveAdventure } from '../../storage/adventureStore.ts'
import { useStore } from '../../store/useStore.ts'
import type { Adventure, CampaignAdventure } from '../../types.ts'
import { Modal } from '../common.tsx'
import { notify } from '../ui/dialogStore.ts'
import { AdventureFileSource } from './AdventureFileSource.tsx'
import { useAdventureFile } from './useAdventureFile.ts'
import { formatDate, t } from '../../i18n/i18n.ts'

const union = (a: string[], b: string[]) => [...new Set([...a, ...b])]

/**
 * Aggiorna l'avventura da una versione corretta del file: le scene abbinate conservano
 * avanzamento e appunti, le schede con lo stesso nome si aggiornano senza doppioni.
 */
export function AdventureUpdate({ adventure, link, onClose, onUpdated }: { adventure: Adventure; link: CampaignAdventure; onClose: () => void; onUpdated: (next: Adventure) => void }) {
  const adversaries = useStore((s) => s.adversaries)
  const environments = useStore((s) => s.environments)
  const [draft, setDraft] = useState<AdventureDraft | null>(null)
  const [saving, setSaving] = useState(false)
  const file = useAdventureFile(setDraft, () => setDraft(null))

  const existing = bestiaryFor(adventure, { adversaries, environments })
  const incoming = draft && { adversaries: draft.adversaries.map((a) => a.template), environments: draft.environments.map((e) => e.template) }
  const merge = incoming && mergeBestiary(existing, incoming)
  const scenes = draft && matchScenes(adventure, draft.adventure)
  const oldTitle = new Map(adventure.parts.flatMap((p) => p.scenes.map((s) => [s.id, s.title] as const)))
  const renamed = draft && scenes ? draft.adventure.parts.flatMap((p) => p.scenes).filter((s) => scenes.matches.has(s.id) && oldTitle.get(scenes.matches.get(s.id)!) !== s.title) : []
  const withNotes = scenes?.removed.filter((s) => link.sceneNotes[s.id]?.trim()) ?? []
  const loseCurrent = !!scenes?.removed.some((s) => s.id === link.currentSceneId)

  async function apply() {
    if (!draft || !merge) return
    setSaving(true)
    try {
      const update = applyAdventureUpdate(adventure, draft.adventure, link, merge.idMap)
      const updatedIds = new Set([...merge.updated.adversaries, ...merge.updated.environments].map((item) => item.id))
      const next: Adventure = {
        ...update.adventure,
        bestiary: {
          adversaries: [...existing.adversaries.filter((a) => !updatedIds.has(a.id)), ...merge.updated.adversaries, ...merge.added.adversaries],
          environments: [...existing.environments.filter((e) => !updatedIds.has(e.id)), ...merge.updated.environments, ...merge.added.environments],
        },
      }
      await saveAdventure(next)
      const store = useStore.getState()
      for (const a of [...merge.updated.adversaries, ...merge.added.adversaries]) store.upsertAdversary(a)
      for (const e of [...merge.updated.environments, ...merge.added.environments]) store.upsertEnvironment(e)
      store.updateCampaignAdventure(adventure.id, {
        ...update.progress,
        title: next.title,
        adversaryIds: union(link.adversaryIds, merge.added.adversaries.map((a) => a.id)),
        environmentIds: union(link.environmentIds, merge.added.environments.map((e) => e.id)),
      })
      store.upsertLibraryAdventure(libraryEntryOf(next))
      if (update.orphanNotes.length) {
        const day = formatDate(Date.now())
        const block = [t('Appunti delle scene tolte da «{title}» (aggiornamento del {day}):', { title: next.title, day }), ...update.orphanNotes.map((n) => `— ${n.title}: ${n.note}`)].join('\n')
        const notes = useStore.getState().notes
        store.setNotes(notes.trim() ? `${notes.trimEnd()}\n\n${block}` : block)
      }
      notify(t('«{title}» aggiornata.{v}', { title: next.title, v: update.orphanNotes.length ? t(' Gli appunti delle scene tolte sono nelle note di sessione.') : '' }), { kind: 'success' })
      onUpdated(next)
    } catch (e) {
      file.setError(t('Aggiornamento non riuscito: {e}', { e: e instanceof Error ? e.message : String(e) }))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={t('Aggiorna «{title}» da file', { title: adventure.title })} onClose={onClose} wide dirty={!!draft}>
      <div className="stack">
        <AdventureFileSource file={file} hasDraft={!!draft}>
          <small className="muted">
            {t('Scegli la versione corretta del file. Le scene con lo stesso titolo (o nella stessa posizione) restano le stesse: scena corrente, scene giocate e appunti non si perdono. Le schede con lo stesso nome prendono i dati del file nuovo.')}
          </small>
        </AdventureFileSource>

        {draft && scenes && merge && (
          <>
            <section className="stack tight">
              <h4>{t('Scene')}</h4>
              <small>
                {t('{size} abbinate', { size: scenes.matches.size })}{renamed.length ? t(' ({renamedCount} con il titolo cambiato)', { renamedCount: renamed.length }) : ''} · {t('{addedCount} nuove · {removedCount} tolte', { addedCount: scenes.added.length, removedCount: scenes.removed.length })}
              </small>
              {renamed.length > 0 && (
                <details>
                  <summary>{t('Titoli cambiati')}</summary>
                  <ul>
                    {renamed.map((s) => (
                      <li key={s.id}>
                        <small>
                          {oldTitle.get(scenes.matches.get(s.id)!)} → <b>{s.title}</b>
                        </small>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {scenes.added.length > 0 && (
                <details>
                  <summary>{t('Scene nuove')}</summary>
                  <ul>
                    {scenes.added.map((s) => (
                      <li key={s.id}>
                        <small>{s.title}</small>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {scenes.removed.length > 0 && (
                <details open>
                  <summary>{t('Scene che non ci sono più')}</summary>
                  <ul>
                    {scenes.removed.map((s) => (
                      <li key={s.id}>
                        <small>
                          {s.title}
                          {link.sceneNotes[s.id]?.trim() ? t(' · i tuoi appunti andranno nelle note di sessione') : ''}
                          {link.playedSceneIds.includes(s.id) ? t(' · era giocata') : ''}
                        </small>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {loseCurrent && <div className="callout warn">{t('La scena corrente non c’è più: dopo l’aggiornamento scegline un’altra.')}</div>}
              {withNotes.length > 0 && <small className="muted">{t('Nessun appunto va perso: quelli delle scene tolte finiscono nelle note di sessione.')}</small>}
            </section>

            {(merge.updated.adversaries.length + merge.updated.environments.length + merge.added.adversaries.length + merge.added.environments.length > 0) && (
              <section className="stack tight">
                <h4>{t('Bestiario')}</h4>
                {merge.updated.adversaries.length + merge.updated.environments.length > 0 && (
                  <small>{t('Aggiornate: {join}', { join: [...merge.updated.adversaries, ...merge.updated.environments].map((item) => item.name).join(', ') })}</small>
                )}
                {merge.added.adversaries.length + merge.added.environments.length > 0 && (
                  <small>{t('Nuove: {join}', { join: [...merge.added.adversaries, ...merge.added.environments].map((item) => item.name).join(', ') })}</small>
                )}
              </section>
            )}

            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button onClick={onClose}>{t('Annulla')}</button>
              <button className="primary" disabled={saving || file.busy} onClick={() => void apply()}>
                {t('Aggiorna l’avventura')}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
