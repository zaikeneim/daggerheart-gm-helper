import { useState } from 'react'
import type { PC } from '../../types.ts'
import { hasClass, subclassOf } from '../../rules/classAccess.ts'
import { classStage, isUnstoppable, selectedPrayerValue, type PrayerSelection } from '../../rules/classState.ts'
import { classUses, CORE_COUNTER, prayerSetup, type ClassAction } from '../../rules/classActions.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { usePcsInPlay } from '../usePcsInPlay.ts'
import { ClassIdentityTools } from './ClassIdentityTools.tsx'
import { t } from '../../i18n/i18n.ts'

/** La selezione non spende nulla: il chiamante consuma i dadi soltanto quando conferma l'azione. */
export function PrayerPicker({ selection, onChange, ownerId }: { selection: PrayerSelection | null; onChange: (selection: PrayerSelection | null) => void; ownerId?: string }) {
  const pcs = usePcsInPlay()
  const candidates = pcs.filter((p) => hasClass(p, 'seraph') && (p.classState?.prayerDice?.length ?? 0) > 0 && (!ownerId || p.id === ownerId))
  const donorId = ownerId ?? selection?.ownerId ?? ''
  const donor = candidates.find((p) => p.id === donorId)
  if (!candidates.length) return null
  return <details className="stack tight">
    <summary>{t('Dadi Preghiera disponibili')}</summary>
    {!ownerId && <label className="field">{t('Consacrato che offre Preghiera')}<select value={donorId} onChange={(e) => onChange(e.target.value ? { ownerId: e.target.value, dieIds: [] } : null)}><option value="">{t('Nessuno')}</option>{candidates.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
    {donor && <div className="row tight">{donor.classState!.prayerDice!.map((d, i) => <label className="tag" key={d.id}>
      <input type="checkbox" checked={selection?.dieIds.includes(d.id) ?? false} onChange={(e) => onChange({ ownerId: donor.id, dieIds: e.target.checked ? [...(selection?.dieIds ?? []), d.id] : (selection?.dieIds ?? []).filter((key) => key !== d.id) })} />{' '}{t('Dado {n}', { n: i + 1 })}: {d.value}
    </label>)}</div>}
    <small>{t('Totale scelto: {selectedPrayerValue}. Verifica al tavolo la portata Lontana.', { selectedPrayerValue: selectedPrayerValue(pcs, selection) })}</small>
  </details>
}

export function PrayerToRoll({ targetId, onValue }: { targetId: string; onValue: (value: number) => void }) {
  const pcs = usePcsInPlay()
  const [selection, setSelection] = useState<PrayerSelection | null>(null)
  const [problem, setProblem] = useState('')
  const value = selectedPrayerValue(pcs, selection)
  if (!pcs.some((p) => hasClass(p, 'seraph') && p.classState?.prayerDice?.length)) return null
  return <div className="callout stack tight">
    <PrayerPicker selection={selection} onChange={setSelection} />
    <button className="small" disabled={!value} onClick={() => {
      if (!selection) return
      const result = useStore.getState().actPcClass(selection.ownerId, { kind: 'prayerSpend', dieIds: selection.dieIds, targetId, purpose: 'roll' })
      if (result.problem) return setProblem(result.problem)
      onValue(result.value ?? 0)
      setSelection(null)
      setProblem('')
    }}>{t('Aggiungi Preghiera al tiro già effettuato (+{value}', { value })})</button>
    {problem && <small role="alert">{problem}</small>}
  </div>
}

/** Stesso linguaggio sulla scheda e al tavolo: solo i privilegi pertinenti al PG. */
export function CoreClassQuick({ pc }: { pc: PC }) {
  const [dialog, setDialog] = useState<'rally' | 'prayer' | 'prayerInit' | 'eloquent' | null>(null)
  const [problem, setProblem] = useState('')
  const [stressDie, setStressDie] = useState('')
  const act = (action: ClassAction) => setProblem(useStore.getState().actPcClass(pc.id, action).problem ?? '')
  const rally = pc.classState?.rallyDice ?? []
  const prayers = pc.classState?.prayerDice ?? []
  const active = isUnstoppable(pc)
  return <div className="stack tight core-class-tools">
    <ClassIdentityTools pc={pc} />
    {hasClass(pc, 'bard') && <button className="small" disabled={pc.dead || classUses(pc, CORE_COUNTER.rally) < 1} onClick={() => setDialog('rally')}>{t('Chiamata A Raccolta…')}</button>}
    {subclassOf(pc, 'bard') === 'Oratore' && classStage(pc, 'bard') !== 'foundation' && <button className="small" disabled={pc.dead || pc.unconscious || classUses(pc, CORE_COUNTER.eloquent) < 1} onClick={() => setDialog('eloquent')}>{t('Eloquente: mossa di riposo a un alleato…')}</button>}
    {hasClass(pc, 'seraph') && <div className="row tight">
      <button className="small" disabled={pc.dead || classUses(pc, CORE_COUNTER.prayer) < 1} onClick={() => setDialog('prayerInit')}>{t('Prepara Dadi Preghiera')}</button>
      {!!prayers.length && <><small>{t('Preghiera: {join}', { join: prayers.map((d) => d.value).join(' · ') })}</small><button className="small ghost" onClick={() => setDialog('prayer')}>{t('Preghiera → Speranza…')}</button></>}
    </div>}
    {hasClass(pc, 'guardian') && (active ? <details>
      <summary>{t('Inarrestabile {value}', { value: pc.classState!.unstoppable!.value })}/d{pc.classState!.unstoppable!.sides}</summary>
      <small>{t('Danni fisici: una gravità in meno. Bonus ai danni pari al dado; immunità a Trattenuto/Vulnerabile. Conferma i PF inflitti nel pannello dei dadi per avanzarlo.')}</small>
      <button className="small ghost" onClick={() => act({ kind: 'endUnstoppable' })}>{t('Termina Inarrestabile')}</button>
    </details> : <button className="small" disabled={pc.dead || classUses(pc, CORE_COUNTER.unstoppable) < 1} onClick={() => act({ kind: 'unstoppable' })}>{t('Diventa Inarrestabile')}</button>)}
    {rally.map((die) => <div className="row tight" key={die.id}><small>{t('Dado A Raccolta d{sides}', { sides: die.sides })}</small><button className="small ghost" disabled={pc.stressMarked < 1} onClick={() => setStressDie(die.id)}>{t('A Raccolta → Stress…')}</button></div>)}
    {problem && <small role="alert">{problem}</small>}
    {dialog === 'rally' && <RallyDialog pc={pc} onClose={() => setDialog(null)} />}
    {dialog === 'prayer' && <PrayerHopeDialog pc={pc} onClose={() => setDialog(null)} />}
    {dialog === 'prayerInit' && <PrayerInitDialog pc={pc} onClose={() => setDialog(null)} />}
    {dialog === 'eloquent' && <EloquentRestDialog pc={pc} onClose={() => setDialog(null)} />}
    {stressDie && <RallyStressDialog pcId={pc.id} dieId={stressDie} onClose={() => setStressDie('')} />}
  </div>
}

function EloquentRestDialog({ pc, onClose }: { pc: PC; onClose: () => void }) {
  const allies = usePcsInPlay().filter((p) => p.id !== pc.id && !p.dead)
  const [targetId, setTargetId] = useState(allies[0]?.id ?? '')
  const [problem, setProblem] = useState('')
  return <Modal title={t('Eloquente: interludio aggiuntivo')} onClose={onClose}>
    <p>{t('Questa scelta usa Eloquente per la sessione e concede all’alleato una mossa aggiuntiva al prossimo riposo. Le altre opzioni del privilegio restano da gestire al tavolo, con lo stesso contatore.')}</p>
    <label className="field">{t('Alleato incoraggiato')}<select value={targetId} onChange={(e) => setTargetId(e.target.value)}>{allies.map((p) => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label>
    {problem && <p role="alert">{problem}</p>}
    <div className="row"><button className="primary" disabled={!targetId} onClick={() => {
      const result = useStore.getState().actPcClass(pc.id, { kind: 'eloquentRest', targetId })
      if (result.problem) setProblem(result.problem)
      else onClose()
    }}>{t('Concedi la mossa aggiuntiva')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
  </Modal>
}

function PrayerInitDialog({ pc, onClose }: { pc: PC; onClose: () => void }) {
  const [raw, setRaw] = useState('')
  const [problem, setProblem] = useState('')
  const { count, extra } = prayerSetup(pc)
  return <Modal title={t('Prepara Dadi Preghiera')} onClose={onClose}>
    <p>{count + extra} d4{extra ? t(', poi si scarta il più basso ({count} dadi conservati)', { count }) : ''}{t('. Una preparazione per sessione; un riposo non la rinnova.')}</p>
    <label className="field">{t('Valori tirati al tavolo (vuoto = tira nell’app)')}<input placeholder={t('Es. 1, 4')} value={raw} onChange={(e) => setRaw(e.target.value)} /></label>
    {problem && <p role="alert">{problem}</p>}
    <div className="row"><button className="primary" onClick={() => {
      const values = raw.trim() ? raw.trim().split(/[,;\s]+/).map(Number) : undefined
      const result = useStore.getState().actPcClass(pc.id, { kind: 'prayerInit', values })
      if (result.problem) setProblem(result.problem)
      else onClose()
    }}>{t('Registra i Dadi Preghiera')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
  </Modal>
}

function RallyDialog({ pc, onClose }: { pc: PC; onClose: () => void }) {
  const pcs = usePcsInPlay().filter((p) => p.id !== pc.id)
  const [targets, setTargets] = useState(pcs.map((p) => p.id))
  const [boons, setBoons] = useState<Record<string, 'hope' | 'stress'>>({})
  const [problem, setProblem] = useState('')
  const maestro = subclassOf(pc, 'bard') === 'Trovatore' && classStage(pc, 'bard') !== 'foundation'
  return <Modal title={t('Chiamata A Raccolta')} onClose={onClose}>
    <p>{t('Descrivi come raduni il gruppo. Il tuo personaggio riceve sempre il dado; scegli gli alleati presenti.')}</p>
    <div className="stack tight">{pcs.map((p) => <div className="row" key={p.id}>
      <label><input type="checkbox" checked={targets.includes(p.id)} onChange={(e) => setTargets(e.target.checked ? [...targets, p.id] : targets.filter((key) => key !== p.id))} /> {p.name}</label>
      {maestro && targets.includes(p.id) && <label>{t('Beneficio di Maestro per {name}', { name: p.name })}<select value={boons[p.id] ?? 'hope'} onChange={(e) => setBoons({ ...boons, [p.id]: e.target.value as 'hope' | 'stress' })}><option value="hope">{t('+1 Speranza')}</option><option value="stress">{t('−1 Stress')}</option></select></label>}
    </div>)}</div>
    {problem && <p role="alert">{problem}</p>}
    <div className="row"><button className="primary" onClick={() => {
      const result = useStore.getState().actPcClass(pc.id, { kind: 'rally', targets, boons: maestro ? Object.fromEntries(targets.map((id) => [id, boons[id] ?? 'hope'])) : undefined })
      if (result.problem) setProblem(result.problem)
      else onClose()
    }}>{t('Assegna i dadi')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
  </Modal>
}

function PrayerHopeDialog({ pc, onClose }: { pc: PC; onClose: () => void }) {
  const pcs = usePcsInPlay()
  const [targetId, setTargetId] = useState(pc.id)
  const [selection, setSelection] = useState<PrayerSelection | null>(null)
  const [problem, setProblem] = useState('')
  const value = selectedPrayerValue(pcs, selection)
  return <Modal title={t('Dadi Preghiera per Speranza')} onClose={onClose}>
    <label className="field">{t('Destinatario della Preghiera')}<select value={targetId} onChange={(e) => setTargetId(e.target.value)}>{pcs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <PrayerPicker selection={selection} onChange={setSelection} ownerId={pc.id} />
    {problem && <p role="alert">{problem}</p>}
    <div className="row"><button className="primary" disabled={!value} onClick={() => {
      if (!selection) return
      const result = useStore.getState().actPcClass(pc.id, { kind: 'prayerSpend', dieIds: selection.dieIds, targetId, purpose: 'hope' })
      if (result.problem) setProblem(result.problem)
      else onClose()
    }}>{t('Guadagna {value} Speranza', { value })}</button><button onClick={onClose}>{t('Annulla')}</button></div>
  </Modal>
}

function RallyStressDialog({ pcId, dieId, onClose }: { pcId: string; dieId: string; onClose: () => void }) {
  const [value, setValue] = useState<number | ''>('')
  const [problem, setProblem] = useState('')
  return <Modal title={t('A Raccolta: rimuovi Stress')} onClose={onClose}>
    <label className="field">{t('Valore tirato al tavolo (vuoto = tira nell’app)')}<input type="number" value={value} onChange={(e) => setValue(e.target.value === '' ? '' : Number(e.target.value))} /></label>
    {problem && <p role="alert">{problem}</p>}
    <div className="row"><button className="primary" onClick={() => {
      const result = useStore.getState().actPcClass(pcId, { kind: 'rallySpend', dieId, purpose: 'stress', ...(value !== '' ? { tableValue: value } : {}) })
      if (result.problem) setProblem(result.problem)
      else onClose()
    }}>{t('Spendi il dado e rimuovi Stress')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
  </Modal>
}
