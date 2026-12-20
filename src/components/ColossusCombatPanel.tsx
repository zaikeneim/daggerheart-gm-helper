import { useState } from 'react'
import type { Combat } from '../types.ts'
import { colossusDefeated, colossusProblem, type ColossusCombat } from '../rules/colossusCombat.ts'
import { rollCommandProblem, rollCommandStamp } from '../store/rollCommandGuard.ts'
import { useStore } from '../store/useStore.ts'
import { notifyUndoable } from './ui/undoActions.ts'
import { Pips } from './common.tsx'
import { ColossusSpacePanel } from './ColossusSpacePanel.tsx'
import { t } from '../i18n/i18n.ts'

export function ColossusCombatPanel() {
  const combat = useStore((s) => s.combat)!
  const groups = Array.isArray(combat.colossi) ? combat.colossi : []
  const [name, setName] = useState(''), [ids, setIds] = useState<string[]>([])
  const [major, setMajor] = useState(10), [severe, setSevere] = useState(20), [stress, setStress] = useState(6)
  const [ownThresholds, setOwnThresholds] = useState(false)
  const [problem, setProblem] = useState('')
  function save(group: ColossusCombat | null, id: string) {
    const changed = rollCommandProblem(rollCommandStamp())
    if (changed) return setProblem(changed)
    const s = useStore.getState(), current = s.combat
    if (!current || current.id !== combat.id) return setProblem(t('Scontro cambiato: riapri i segmenti del colosso.'))
    const error = group && colossusProblem(current, group)
    if (error) return setProblem(error)
    const others = (Array.isArray(current.colossi) ? current.colossi : []).filter((g) => g?.id !== id)
    useStore.setState({ combat: { ...current, colossi: group ? [...others, group] : others } })
    s.addLog('combat', group ? t('{name}: segmenti e proprietà del colosso aggiornati', { name: group.name }) : t('Rimosso il legame del colosso; statistiche attuali dei segmenti conservate'))
    setProblem(''); notifyUndoable(t('Colosso aggiornato.'))
  }
  return <details className="panel stack"><summary><b>{t('Colossi · segmenti dello scontro')}</b></summary><div className="stack">
    <p className="muted">{t('Scegli le istanze che rappresentano segmenti, con PF e Difficoltà propri. Stress e, normalmente, soglie vengono condivisi: le statistiche indicate sostituiscono quelle delle istanze, senza modificare il bestiario. Il legame è esplicito e resta in questo scontro.')}</p>
    {groups.map((g, i) => g ? <Group key={g.id ?? i} group={g} combat={combat} save={save} /> : <p key={i} role="alert">{t('Legame del colosso non valido: correggi il backup prima di usarlo.')}</p>)}
    <fieldset className="stack tight"><legend>{t('Collega un nuovo colosso')}</legend><div className="fields">
      <label className="field">{t('Nome del colosso')}<input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field">{t('Soglia Maggiore comune')}<input type="number" min={1} disabled={ownThresholds} value={major} onChange={(e) => setMajor(Number(e.target.value))} /></label>
      <label className="field">{t('Soglia Grave comune')}<input type="number" min={1} disabled={ownThresholds} value={severe} onChange={(e) => setSevere(Number(e.target.value))} /></label>
      <label className="field">{t('Stress comune massimo')}<input type="number" min={0} max={100} value={stress} onChange={(e) => setStress(Number(e.target.value))} /></label>
    </div><label><input type="checkbox" checked={ownThresholds} onChange={(e) => setOwnThresholds(e.target.checked)} />{t('Eccezione del colosso: conserva le soglie proprie già preparate per ogni segmento')}</label><div className="stack tight">{combat.adversaries.filter((a) => a.template.type !== 'Minion').map((a) => <label key={a.id}><input type="checkbox" checked={ids.includes(a.id)} disabled={groups.some((g) => g?.segmentIds?.includes(a.id))} onChange={(e) => setIds(e.target.checked ? [...ids, a.id] : ids.filter((id) => id !== a.id))} />{t('Segmento: {label}', { label: a.label })}</label>)}</div>
      <button onClick={() => {
        const current = useStore.getState().combat
        if (!current || current.id !== combat.id) return setProblem(t('Scontro cambiato: riapri i segmenti del colosso.'))
        const group: ColossusCombat = { id: crypto.randomUUID(), name: name.trim(), segmentIds: ids, major, severe, stress, stressMarked: 0, brokenIds: [], fatalIds: [], cohesion: {}, ...(ownThresholds ? { ownThresholds: true } : {}) }
        const error = colossusProblem(current, group)
        if (error) return setProblem(error)
        save(group, group.id); setName(''); setIds([])
      }}>{t('Collega i segmenti · Stress condiviso iniziale 0')}</button>
    </fieldset>
    <small>{t('PF esauriti: segmento Distrutto. Fatale o una Coesione interamente distrutta sconfiggono tutto il colosso; altrimenti servono tutti i segmenti. Spezzato impedisce azioni e reazioni, conservando i passivi. Le caratteristiche della struttura e la possibilità narrativa dei movimenti restano da risolvere con il GM. Rimuovere il legame conserva le statistiche attuali; Annulla ripristina la configurazione precedente.')}</small>
    {problem && <p role="alert">{problem}</p>}
  </div></details>
}

function Group({ group, combat, save }: { group: ColossusCombat; combat: Combat; save: (group: ColossusCombat | null, id: string) => void }) {
  const [cohesion, setCohesion] = useState<Record<string, string>>(() => Object.fromEntries((Array.isArray(group.segmentIds) ? group.segmentIds : []).map((id) => [id, Object.entries(group.cohesion ?? {}).filter(([, ids]) => Array.isArray(ids) && ids.includes(id)).map(([key]) => key).join(', ')])))
  const error = colossusProblem(combat, group)
  if (error) return <section className="callout"><p role="alert">{group.name || t('Colosso')}: {error}</p><button onClick={() => save(null, group.id)}>{t('Rimuovi il legame non valido')}</button></section>
  const patch = (update: Partial<ColossusCombat>) => {
    const fresh = useStore.getState().combat?.colossi?.find((g) => g.id === group.id)
    if (fresh) save({ ...fresh, ...update }, group.id)
  }
  const defeated = colossusDefeated(combat, group)
  return <section className="card stack tight" aria-label={t('Colosso {name}', { name: group.name })}><h3>{group.name} · {defeated ? t('sconfitto') : t('in azione')}</h3>
    <small>{group.ownThresholds ? t('Soglie proprie di ogni segmento conservate') : t('Soglie comuni {major}/{severe}', { major: group.major, severe: group.severe })}{' '}{t('· Stress unico per tutti i segmenti. Azioni e Riflettori restano distinti per segmento.')}</small>
    <div className="track"><span>{t('Stress condiviso {stressMarked}', { stressMarked: group.stressMarked })}/{group.stress}</span><Pips title={t('Stress di {name}', { name: group.name })} kind="stress" max={group.stress} filled={group.stressMarked} onSet={(value) => patch({ stressMarked: value })} /></div>
    {group.segmentIds.map((id) => {
      const a = combat.adversaries.find((a) => a.id === id)!
      return <div className="row tight" key={id}><b>{t('{label} · PF {hpMarked}', { label: a.label, hpMarked: a.hpMarked })}/{a.template.hp}{a.hpMarked >= a.template.hp ? t(' · Distrutto') : ''}</b>
        <label><input type="checkbox" checked={group.brokenIds.includes(id)} onChange={(e) => patch({ brokenIds: e.target.checked ? [...group.brokenIds, id] : group.brokenIds.filter((x) => x !== id) })} />{t('Spezzato: {label}', { label: a.label })}</label>
        <label><input type="checkbox" checked={group.fatalIds.includes(id)} onChange={(e) => patch({ fatalIds: e.target.checked ? [...group.fatalIds, id] : group.fatalIds.filter((x) => x !== id) })} />{t('Fatale: {label}', { label: a.label })}</label>
        <label className="field">{t('Coesioni di {label}', { label: a.label })}<input value={cohesion[id] ?? ''} onChange={(e) => setCohesion({ ...cohesion, [id]: e.target.value })} placeholder="A, B" /></label>
      </div>
    })}
    <button onClick={() => {
      const next: Record<string, string[]> = Object.create(null)
      for (const id of group.segmentIds) for (const label of new Set((cohesion[id] ?? '').split(',').map((s) => s.trim()).filter(Boolean))) (next[label] ??= []).push(id)
      patch({ cohesion: next })
    }}>{t('Applica le Coesioni di {name}', { name: group.name })}</button>
    <ColossusSpacePanel combat={combat} group={group} patch={patch} />
    <button className="small ghost" onClick={() => save(null, group.id)}>{t('Rimuovi il legame di {name}', { name: group.name })}</button>
  </section>
}
