import { lazy, Suspense, useState } from 'react'
import { pcsInPlay } from '../../rules/party.ts'
import type { JourneyEchoPlan } from '../../rules/journeyEchoes.ts'
import { applyJourneyEchoCommand, initializeJourneyEchoesCommand, journeyEchoStamp } from '../../store/journeyEchoActions.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

const LevelUpModal = lazy(() => import('../pc/LevelUpModal.tsx').then((m) => ({ default: m.LevelUpModal })))

export default function JourneyEchoDialog({ onClose }: { onClose: () => void }) {
  const campaign = useStore((s) => s.campaign), pcs = useStore((s) => s.pcs)
  const group = pcsInPlay(pcs, campaign), history = campaign.journeyEchoes
  const [expected] = useState(journeyEchoStamp)
  const [names, setNames] = useState(() => Array.from({ length: Math.max(1, Math.min(10, group[0]?.level ?? 1)) }, (_, i) => i ? t('Eco già posseduta {i}', { i: i + 1 }) : t('Eco iniziale')))
  const [name, setName] = useState(''), [sanctuary, setSanctuary] = useState('')
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState('')
  const [plans, setPlans] = useState<Record<string, JourneyEchoPlan>>({}), [planning, setPlanning] = useState<string | null>(null)
  const actor = group.find((pc) => pc.id === planning)
  if (actor) return <Suspense fallback={<p role="status">{t('Apertura avanzamento…')}</p>}><LevelUpModal pc={actor} onClose={() => setPlanning(null)} onPlan={(picks, choices) => {
    setPlans({ ...plans, [actor.id]: structuredClone({ picks, choices }) }); setConfirmed(false); return null
  }} /></Suspense>
  return <Modal title={history ? t('Nuova Eco e avanzamento del gruppo') : t('Echi già posseduti dal gruppo')} onClose={onClose} wide dirty={Object.keys(plans).length > 0 || name.trim() !== '' || sanctuary.trim() !== ''}>
    <div className="stack">
      {!history ? <>
        <p>{t('Registra solo gli Echi già posseduti, incluso quello iniziale. Tutti i PG del gruppo attivo devono avere lo stesso livello, pari al numero di Echi. Questa operazione non modifica le schede né ripete gli avanzamenti storici.')}</p>
        <small>{t('Gruppo attivo:')}{' '}{group.map((pc) => t('{name} (livello {level})', { name: pc.name, level: pc.level })).join(', ') || 'nessuno'}.</small>
        {names.map((value, i) => <label className="field" key={i}>{t('Nome Eco già posseduta {n}', { n: i + 1 })}<input value={value} onChange={(e) => { setNames(names.map((old, n) => n === i ? e.target.value : old)); setConfirmed(false) }} /></label>)}
        <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Il GM conferma gli Echi già posseduti e i livelli attuali del gruppo.')}</label>
      </> : <>
        <p>{t('Una nuova Eco, raccolta in un santuario, concede un avanzamento a ogni membro del gruppo attivo. Prepara le scelte di tutti prima di applicare la conseguenza. Annullare conserva le schede attuali.')}</p>
        <label className="field">{t('Nome della nuova Eco')}<input value={name} onChange={(e) => { setName(e.target.value); setConfirmed(false) }} /></label>
        <label className="field">{t('Santuario della nuova Eco')}<input value={sanctuary} onChange={(e) => { setSanctuary(e.target.value); setConfirmed(false) }} /></label>
        {group.map((pc) => <div className="row between" key={pc.id}><span>{t('{name} · livello {level}', { name: pc.name, level: pc.level })} → {pc.level + 1}{plans[pc.id] ? t(' · scelte pronte') : ''}</span><button disabled={pc.level >= 10} onClick={() => setPlanning(pc.id)}>{plans[pc.id] ? t('Rivedi scelte') : t('Prepara avanzamento')} · {pc.name}</button></div>)}
        <small>{t('Rivedere le scelte apre un nuovo piano; il precedente resta valido finché non lo sostituisci. Al livello 10 non ci sono altri avanzamenti.')}</small>
        <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Il GM conferma una nuova Eco raccolta in questo santuario e gli avanzamenti di tutto il gruppo.')}</label>
      </>}
      {problem && <p role="alert">{problem}</p>}
      <div className="row between"><button onClick={onClose}>{t('Annulla')}</button><button className="primary" disabled={!confirmed || !group.length || !!history && (group.some((pc) => !plans[pc.id]) || !name.trim() || !sanctuary.trim())} onClick={() => {
        const error = history ? applyJourneyEchoCommand(expected, { confirmed, name, sanctuary, plans }) : initializeJourneyEchoesCommand(expected, names, confirmed)
        if (error) setProblem(error); else onClose()
      }}>{history ? t('Applica Eco e avanzamenti insieme') : t('Registra lo storico senza modificare i PG')}</button></div>
    </div>
  </Modal>
}
