import { useEffect, useRef, useState } from 'react'
import { ADVENTURE_TEMPLATE_MD } from '../../data/adventureTemplate.ts'
import { markdownToBlocks } from '../../import/adventure/markdown.ts'
import { type AdventureDraft, structureAdventure } from '../../import/adventure/structure.ts'
import { attachAdventure, castPlacesLabel, libraryEntryOf, preparedEncounters, sceneCount, toolFromRule } from '../../rules/adventure.ts'
import type { PregenMode } from '../../rules/pregen.ts'
import { saveAdventure } from '../../storage/adventureStore.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { Adventure } from '../../types.ts'
import { downloadText } from '../../utils.ts'
import { Field, Modal } from '../common.tsx'
import { AdventureFileSource } from './AdventureFileSource.tsx'
import { addPregensToParty, applyAttachPlan } from './adventureHooks.ts'
import { PregenModePicker, PregenSummary } from './PregenPanel.tsx'
import { useAdventureFile } from './useAdventureFile.ts'
import { assignToAdventure } from '../../rules/party.ts'
import { adversaryTypeLabel, environmentTypeLabel } from '../../i18n/labels.ts'

/** Importazione di un'avventura: scelta del file, revisione della bozza, salvataggio */
export function AdventureImport({ onClose, onImported, initialFile }: { onClose: () => void; onImported: (adventureId: string) => void; initialFile?: File }) {
  const hasActive = useStore((s) => (s.campaign.adventures ?? []).some((a) => a.status === 'active'))
  const [draft, setDraft] = useState<AdventureDraft | null>(null)
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [title, setTitle] = useState('')
  const [shareable, setShareable] = useState(true)
  const [activate, setActivate] = useState(!hasActive)
  const [skipAdversaries, setSkipAdversaries] = useState<Set<string>>(new Set())
  const [trackerRules, setTrackerRules] = useState<Set<string>>(new Set())
  const partySize = useStore((s) => s.pcs.length)
  const hasCompendium = useStore((s) => s.domainCards.length + s.weapons.length > 0)
  const [pregenMode, setPregenMode] = useState<PregenMode>(hasCompendium ? 'manual' : 'document')
  const [selectedPregens, setSelectedPregens] = useState<Set<string>>(new Set())
  const [prepareEncounters, setPrepareEncounters] = useState(true)
  const [createFactions, setCreateFactions] = useState(false)
  const [castAndPlaces, setCastAndPlaces] = useState(true)
  const [done, setDone] = useState<string[] | null>(null)
  const [doneId, setDoneId] = useState<string | null>(null)

  const applyDraft = (d: AdventureDraft) => {
    setDraft(d)
    setTitle(d.adventure.title)
    setShareable(d.adventure.shareable)
    setSkipAdversaries(new Set())
    setTrackerRules(new Set())
    // con il gruppo vuoto i pregenerati si propongono tutti
    setSelectedPregens(new Set(partySize === 0 ? (d.adventure.pregens ?? []).map((p) => p.id) : []))
  }
  const file = useAdventureFile(applyDraft, () => setDraft(null))

  // file arrivato dall'import unico o trascinato: si legge una volta sola
  const started = useRef(false)
  useEffect(() => {
    if (!initialFile || started.current) return
    started.current = true
    void file.pick(initialFile)
  }, [initialFile, file])

  const tryExample = () => applyDraft(structureAdventure(markdownToBlocks(ADVENTURE_TEMPLATE_MD), { fileName: 'modello-avventura.md', kind: 'markdown' }))

  async function save() {
    if (!draft) return
    setSaving(true)
    setSaveError('')
    try {
      const adversaries = draft.adversaries.map((a) => a.template).filter((a) => !skipAdversaries.has(a.id))
      const environments = draft.environments.map((e) => e.template).filter((e) => !skipAdversaries.has(e.id))
      const adventure: Adventure = {
        ...draft.adventure,
        title: title.trim() || draft.adventure.title,
        shareable,
        adversaryIds: adversaries.map((a) => a.id),
        environmentIds: environments.map((e) => e.id),
        // copia delle schede: l'avventura si potrà aggiungere a un'altra campagna anche se il bestiario cambia
        bestiary: { adversaries, environments },
      }
      await saveAdventure(adventure)
      const store = useStore.getState()
      const chosenPregens = (adventure.pregens ?? []).filter((p) => selectedPregens.has(p.id))
      const plan = attachAdventure(adventure, { adversaries, environments }, {
        active: activate,
        trackerRuleIds: [...trackerRules],
        prepareEncounters,
        createFactions,
        pcCount: partySize + chosenPregens.length,
        existingFactions: store.campaign.factions.map((f) => f.name),
        castAndPlaces,
        existingNpcs: (store.campaign.npcs ?? []).map((n) => n.name),
        existingLocations: (store.campaign.locations ?? []).map((l) => l.name),
        existingEncounters: store.encounters,
        makeId: uid,
      })
      applyAttachPlan(plan)
      store.upsertLibraryAdventure(libraryEntryOf(adventure))
      // i pregenerati in una campagna che ha già un gruppo diventano il gruppo di questa avventura
      const hadPcs = useStore.getState().pcs.length > 0
      const party = chosenPregens.length
        ? addPregensToParty(chosenPregens, pregenMode, adventure.title, (ids) => {
            const { campaign, setCampaign } = useStore.getState()
            setCampaign({ adventures: assignToAdventure(campaign, adventure.id, ids, hadPcs).adventures })
          })
        : []
      const summary = [
        party.length > 0 && `Nel gruppo: ${party.join('; ')}.`,
        plan.encounters.length > 0 && `${plan.encounters.length} scontri preparati in “Prepara scontro”.`,
        plan.npcs.length + plan.locations.length > 0 && `In Campagna: ${castPlacesLabel(plan.npcs.length, plan.locations.length)}.`,
      ].filter((x): x is string => !!x)
      if (summary.length) setDone(summary)
      else onImported(adventure.id)
      setDoneId(adventure.id)
    } catch (e) {
      setSaveError(`Salvataggio non riuscito: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setSaving(false)
    }
  }

  const toggle = (set: Set<string>, id: string) => {
    const next = new Set(set)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  }

  const a = draft?.adventure
  const trackerSuggestions = a?.rules.filter((r) => r.suggestion?.kind === 'tracker') ?? []
  const factionRules = a?.rules.filter((r) => r.suggestion?.kind === 'factionStates') ?? []
  const busy = file.busy || saving

  return (
    <Modal title="Importa un’avventura" onClose={onClose} wide dirty={!!draft && !done}>
      <div className="stack">
        <AdventureFileSource file={file} hasDraft={!!draft}>
          <small className="muted">
            PDF, documento Word (.docx) o Markdown (.md). Il testo resta solo in questo browser; l’app ne riconosce sessioni, scene, testo da leggere, PNG, luoghi e schede degli avversari. Controlla la bozza prima di salvarla.
          </small>
        </AdventureFileSource>
        {!draft && !file.pdf && !file.busy && <AdventureFormatGuide onTry={tryExample} />}
        {saving && <small role="status">Salvataggio…</small>}
        {saveError && <div className="callout fear">{saveError}</div>}

        {draft && a && (
          <>
            <div className="grid cols-2">
              <section className="stack tight">
                <Field label="Titolo">
                  <input value={title} onChange={(e) => setTitle(e.target.value)} />
                </Field>
                {a.subtitle && <small className="muted">{a.subtitle}</small>}
                <div className="row tight">
                  {a.meta.partySize && <span className="tag">{a.meta.partySize} PG</span>}
                  {a.meta.level && <span className="tag">livello {a.meta.level}</span>}
                  {a.meta.tier && <span className="tag">Tier {a.meta.tier}</span>}
                  {a.meta.sessions && <span className="tag">{a.meta.sessions} sessioni</span>}
                  <span className="tag">{a.lang === 'it' ? 'italiano' : 'inglese'}</span>
                </div>
                <label>
                  <input type="checkbox" checked={activate} onChange={(e) => setActivate(e.target.checked)} /> Rendila l’avventura attiva della campagna
                </label>
                <label>
                  <input type="checkbox" checked={shareable} onChange={(e) => setShareable(e.target.checked)} /> Includi il documento nel backup completo e permetti di esportarlo
                </label>
                <small className="muted">Lascialo spento per avventure pubblicate da altri (PDF ufficiali, moduli acquistati): restano solo in questo browser, come il manuale.</small>
              </section>
              <section className="stack tight">
                <h4>Cosa è stato riconosciuto</h4>
                <small>
                  {a.parts.length} parti · {sceneCount(a)} scene · {a.parts.reduce((n, p) => n + p.scenes.reduce((m, s) => m + s.readAloud.length, 0), 0)} testi da leggere
                </small>
                <small>
                  {a.cast.length} PNG · {a.locations.length} luoghi · {a.epilogues.length} epiloghi · {a.rewards.length} ricompense · {a.rules.length} regole
                </small>
                <small>
                  {a.safety.questions.length} domande per la sessione zero{a.safety.contentNotes ? ' · note sui temi sensibili' : ''}
                </small>
                {a.appendix.length > 0 && <small className="muted">{a.appendix.length} sezioni non classificate: le trovi in “Appendice”.</small>}
                <details>
                  <summary>Struttura</summary>
                  <ul>
                    {a.parts.map((p) => (
                      <li key={p.id}>
                        <b>{p.title}</b>
                        <ul>
                          {p.scenes.map((s) => (
                            <li key={s.id}>
                              {s.title}
                              {s.readAloud.length > 0 && <small className="muted"> · {s.readAloud.length} da leggere</small>}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </details>
                <small className="muted">Titoli e paragrafi finiti nel posto sbagliato si correggono dopo il salvataggio, con «Modifica» nel lettore.</small>
              </section>
            </div>

            {(draft.adversaries.length > 0 || draft.environments.length > 0) && (
              <section className="stack tight">
                <h4>Avversari e ambienti da aggiungere al bestiario</h4>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th></th>
                        <th>Nome</th>
                        <th>Tipo</th>
                        <th>Scheda</th>
                      </tr>
                    </thead>
                    <tbody>
                      {draft.adversaries.map((r) => (
                        <tr key={r.template.id}>
                          <td>
                            <input type="checkbox" checked={!skipAdversaries.has(r.template.id)} onChange={() => setSkipAdversaries(toggle(skipAdversaries, r.template.id))} aria-label={`Aggiungi ${r.template.name}`} />
                          </td>
                          <td>{r.template.name}</td>
                          <td>
                            Tier {r.template.tier} {adversaryTypeLabel(r.template.type)}
                          </td>
                          <td>{r.confidence === 'high' ? <span className="tag ok">completa</span> : <span className="tag warn">da controllare: {r.missing.join(', ')}</span>}</td>
                        </tr>
                      ))}
                      {draft.environments.map((r) => (
                        <tr key={r.template.id}>
                          <td>
                            <input type="checkbox" checked={!skipAdversaries.has(r.template.id)} onChange={() => setSkipAdversaries(toggle(skipAdversaries, r.template.id))} aria-label={`Aggiungi ${r.template.name}`} />
                          </td>
                          <td>{r.template.name}</td>
                          <td>
                            Ambiente · Tier {r.template.tier} {environmentTypeLabel(r.template.type)}
                          </td>
                          <td>{r.confidence === 'high' ? <span className="tag ok">completa</span> : <span className="tag warn">da controllare: {r.missing.join(', ')}</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <small className="muted">Le schede si possono correggere dopo l’importazione dal Bestiario.</small>
              </section>
            )}

            {(trackerSuggestions.length > 0 || factionRules.length > 0) && (
              <section className="stack tight">
                <h4>Strumenti proposti dalle regole dell’avventura</h4>
                {trackerSuggestions.map((r) => {
                  const t = toolFromRule(r, a.title)?.tracker
                  return (
                    <label key={r.id}>
                      <input type="checkbox" checked={trackerRules.has(r.id)} onChange={() => setTrackerRules(toggle(trackerRules, r.id))} /> Crea il tracciato <b>{t?.name}</b> ({t?.min}–{t?.max}
                      {t?.perPc ? ', un valore per PG' : ''})
                    </label>
                  )
                })}
                {factionRules.map((r) => (
                  <small key={r.id} className="muted">
                    «{r.title}»: posizioni {r.suggestion?.kind === 'factionStates' ? r.suggestion.states.join(' / ') : ''}. Crea le fazioni da Campagna → Strumenti.
                  </small>
                ))}
              </section>
            )}

            {(a.pregens?.length ?? 0) > 0 && (
              <section className="stack tight">
                <h4>Personaggi pregenerati ({a.pregens!.length})</h4>
                <PregenModePicker mode={pregenMode} onChange={setPregenMode} />
                {a.pregens!.map((p) => (
                  <label key={p.id} className="row tight" style={{ alignItems: 'flex-start' }}>
                    <input type="checkbox" checked={selectedPregens.has(p.id)} onChange={() => setSelectedPregens(toggle(selectedPregens, p.id))} aria-label={`Aggiungi ${p.name} al gruppo`} />
                    <PregenSummary p={p} />
                  </label>
                ))}
                <small className="muted">
                  I selezionati entrano nel gruppo come PG completi. Gli altri restano nella scheda “Pregenerati” dell’avventura, da aggiungere quando servono.
                </small>
              </section>
            )}

            {preparedEncounters(a).length > 0 && (
              <section className="stack tight">
                <label>
                  <input type="checkbox" checked={prepareEncounters} onChange={(e) => setPrepareEncounters(e.target.checked)} /> <b>Prepara gli scontri</b> ({preparedEncounters(a).length}) in “Prepara scontro”
                </label>
                <ul>
                  {preparedEncounters(a).map(({ scene, partTitle }) => (
                    <li key={scene.id}>
                      <small>
                        <b>{scene.title}</b> <span className="muted">({partTitle})</span>:{' '}
                        {scene.encounter!.entries
                          .map((e) => `${e.count}× ${draft.adversaries.find((x) => x.template.id === e.adversaryId)?.template.name ?? '?'}`)
                          .join(', ')}
                        {scene.encounter!.environmentId && ` · ${draft.environments.find((x) => x.template.id === scene.encounter!.environmentId)?.template.name ?? ''}`}
                      </small>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {a.cast.length + a.locations.length > 0 && (
              <label>
                <input type="checkbox" checked={castAndPlaces} onChange={(e) => setCastAndPlaces(e.target.checked)} /> Porta nella campagna {castPlacesLabel(a.cast.length, a.locations.length)}
              </label>
            )}
            {(a.factions?.length ?? 0) > 0 && (
              <label>
                <input type="checkbox" checked={createFactions} onChange={(e) => setCreateFactions(e.target.checked)} /> Crea le fazioni nella campagna: {a.factions!.map((f) => f.name).join(', ')}
              </label>
            )}

            {done ? (
              <div className="callout stack tight">
                <b>Avventura salvata.</b>
                {done.map((d) => (
                  <small key={d}>{d}</small>
                ))}
                <div className="row" style={{ justifyContent: 'flex-end' }}>
                  <button className="primary" onClick={() => doneId && onImported(doneId)}>
                    Apri l’avventura
                  </button>
                </div>
              </div>
            ) : (
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button onClick={onClose}>Annulla</button>
                <button className="primary" disabled={busy} onClick={() => void save()}>
                  Salva l’avventura
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}

/** Come scrivere un file che l'import capisce al primo colpo, con il modello da scaricare o provare */
function AdventureFormatGuide({ onTry }: { onTry: () => void }) {
  return (
    <details className="panel">
      <summary>Come preparare un file per l’import</summary>
      <div className="stack tight">
        <small>Funziona qualunque documento, ma un Markdown (o un Word con gli stessi titoli) scritto così viene riconosciuto senza correzioni:</small>
        <ul className="format-guide">
          <li>
            <code># Titolo</code> e sotto una riga come <code>4 personaggi · livello 1 · Tier 1 · 1 sessione · tono</code>
          </li>
          <li>
            <code>## Premessa</code> (con <code>**Verità del GM.**</code> per ciò che sa solo il GM), <code>## Sicurezza</code>, <code>## Regole</code> con una <code>###</code> per regola
          </li>
          <li>
            <code>## Parte 1 — Nome</code> (o Atto, Sessione) apre una parte; <code>### Scena 1: Nome</code> apre una scena
          </li>
          <li>
            il testo da leggere ai giocatori va in citazione: <code>&gt; …</code>
          </li>
          <li>
            nel testo: <code>Agilità, Difficoltà 13</code>, <code>Conto alla rovescia «Nome» (6)</code>, <code>3 Nome dell’avversario</code> per lo scontro
          </li>
          <li>
            <code>## PNG</code>, <code>## Luoghi</code>, <code>## Fazioni</code>, <code>## Epiloghi</code>, <code>## Ricompense</code> con <code>### Nome — ruolo</code>
          </li>
          <li>
            <code>## Personaggi pregenerati</code> con la tabella <code>Campo | Valore</code> delle schede esportate dall’app
          </li>
          <li>
            <code>## Appendice</code> con le schede: <code>### Scheda: Nome</code>, poi righe come <code>Rango 1 Seguace</code>, <code>Difficoltà: 10</code>, <code>PF: 1</code>
          </li>
        </ul>
        <div className="row tight">
          <button className="small" onClick={() => downloadText('modello-avventura.md', ADVENTURE_TEMPLATE_MD, 'text/markdown;charset=utf-8')}>
            Scarica il modello (.md)
          </button>
          <button className="small" onClick={onTry}>
            Prova con l’avventura d’esempio
          </button>
        </div>
      </div>
    </details>
  )
}
