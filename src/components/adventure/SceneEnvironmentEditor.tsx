import { lazy, Suspense, useState } from 'react'
import type { Adventure, AdventureScene, EnvironmentTemplate } from '../../types.ts'
import { bestiaryFor } from '../../rules/adventure.ts'
import { assignAdventureEnvironment } from '../../rules/adventureEnvironments.ts'
import { blankEnvironment } from '../../store/factories.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { EnvironmentAtTable } from './EnvironmentAtTable.tsx'
import { Field } from '../common.tsx'
import type { ApplyEdit } from './AdventureEditor.tsx'
import { t } from '../../i18n/i18n.ts'
const EnvironmentEditor = lazy(() => import('../AdversaryEditor.tsx').then((m) => ({ default: m.EnvironmentEditor })))

/** Usa riferimenti esistenti o una copia nuova: mai modifica globale implicita dell'originale. */
export function SceneEnvironmentEditor({ adventure, scene, apply }: { adventure: Adventure; scene: AdventureScene; apply: ApplyEdit }) {
  const library = useStore((s) => s.environments)
  const local = bestiaryFor(adventure, { adversaries: [], environments: library }).environments
  const available = [...local, ...library.filter((e) => !local.some((x) => x.id === e.id))]
  const currentId = scene.encounter?.environmentId ?? scene.environmentId ?? ''
  const [selectedId, setSelectedId] = useState(currentId), [query, setQuery] = useState(''), [allUses, setAllUses] = useState(false)
  const [editing, setEditing] = useState<EnvironmentTemplate | null>(null)
  const selected = available.find((e) => e.id === selectedId)
  const current = available.find((e) => e.id === currentId)
  const filtered = available.filter((e) => e.id === selectedId || e.name.toLocaleLowerCase('it').includes(query.trim().toLocaleLowerCase('it')))
  function assign(environment: EnvironmentTemplate | null) {
    const s = useStore.getState()
    if (environment) s.upsertEnvironment(environment)
    // Si salva anche la copia delle altre schede prima di creare una nuova variante.
    apply(assignAdventureEnvironment({ ...adventure, bestiary: bestiaryFor(adventure, s) }, scene.id, environment, allUses))
    setSelectedId(environment?.id ?? '')
  }
  return <section className="panel flat stack tight" aria-label={t('Ambiente della scena')}>
    <h4>{t('Ambiente della scena')}</h4>
    <p className="muted">{t('Scegli dal compendio o crea una scheda. La variante ha un nuovo identificatore: l’originale e le altre avventure restano intatti. Lo scontro già in corso non viene modificato.')}</p>
    <Field label={t('Cerca ambiente')}><input value={query} onChange={(e) => setQuery(e.target.value)} /></Field>
    <Field label={t('Ambiente da associare')}><select value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
      <option value="">{t('Nessuno')}</option>
      {currentId && !available.some((e) => e.id === currentId) && <option value={currentId} disabled>{t('Riferimento mancante · {currentId}', { currentId })}</option>}
      {filtered.map((e) => <option key={e.id} value={e.id}>{e.name} · R{e.tier}{local.some((x) => x.id === e.id) ? t(' · avventura') : t(' · compendio')}</option>)}
    </select></Field>
    {currentId && <label><input type="checkbox" checked={allUses} onChange={(e) => setAllUses(e.target.checked)} />{t('Sostituisci in tutte le scene che usano questo ambiente')}</label>}
    <div className="row tight">
      <button className="small primary" disabled={selectedId === currentId || (!!selectedId && !selected)} onClick={() => assign(selected ?? null)}>{t('Usa questo ambiente')}</button>
      <button className="small" onClick={() => setEditing(blankEnvironment())}>{t('Crea ambiente…')}</button>
      <button className="small" disabled={!current} onClick={() => current && setEditing({ ...current, id: uid('env'), name: t('{name} · variante', { name: current.name }) })}>{t('Crea variante dell’ambiente…')}</button>
    </div>
    {selected?.source === 'import' && <small className="warn">{t('Scheda dal manuale: l’avventura con questa copia resta nel browser e non viene esportata automaticamente.')}</small>}
    {selected && <details><summary>{t('Anteprima dell’ambiente scelto')}</summary><EnvironmentAtTable environment={selected} embedded /></details>}
    {editing && <Suspense fallback={<p role="status">{t('Apertura editor…')}</p>}><EnvironmentEditor initial={editing} onClose={() => setEditing(null)} onSave={assign} /></Suspense>}
  </section>
}
