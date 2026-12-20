import { useState } from 'react'
import { glamourStoppedEvent, hfClassCommands, hfClassDamageTrigger, hfClassIrePending, HF_CLASS_COMMAND_NAMES, resolveHfClassCommand, type HfClassCommandKind, type HfClassCommandRequest } from '../../rules/witchWarlock.ts'
import { patronDieSides } from '../../rules/hopeFear.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { runDomainAction } from '../../store/domainActions.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

const SPELL: HfClassCommandKind[] = ['worlds', 'night-glamour']
const ALLIES: HfClassCommandKind[] = ['circle', 'moonbeam']
const ONE_ALLY: HfClassCommandKind[] = ['circle-leave', 'moonbeam-leave']
const ENEMY: HfClassCommandKind[] = ['pale-ire', 'harrowing', 'draining-bane']
const HINT: Partial<Record<HfClassCommandKind, string>> = {
  worlds: t('Tiro Incantesimo 13 in un momento di calma; sul successo 1 Stress, uso per riposo e risposte pari al tratto da incantatore.'),
  circle: t('Una volta per riposo: gettoni pari al tratto da incantatore; +2 a soglie, attacchi ed Evasione di chi è nel cerchio. Ogni tiro attacco nel cerchio o attacco avversario mancato toglie un gettone.'),
  'night-glamour': t('Tiro Incantesimo 13. Svanisce quando subisci PF o infliggi danni, a meno di pagare 1 Stress.'),
  moonbeam: t('Una volta per sessione, fino a fine scena: +1 ai Tiri Incantesimo di chi è nella luce.'),
  'pale-ire': t('Una creatura da te Maledetta entro Remota ha fallito un attacco: segna 1 Stress.'),
  harrowing: t('1 Favore: il prossimo attacco di questo avversario contro di te o un alleato entro Prossima ha svantaggio; se fallisce segna 1 Stress.'),
  'draining-bane': t('1 Favore: l’avversario segna 1 Stress, tu ne rimuovi uno; usa il d12 per gli attacchi finché non fallisce.'),
  'patron-fury': t('1 Favore: ai danni dei tuoi attacchi si aggiungono Dadi del Patrono pari al rango, finché non infliggi danni Gravi o termina la scena.'),
  'menacing-reach': t('1 Favore: portata dell’arma primaria aumentata di una categoria fino al primo attacco riuscito con quell’arma.'),
  'deadly-vengeance': t('Dopo PF subiti da un attacco: un Dado del Patrono per Favore; ogni 4+ toglie 1 PF all’attaccante.'),
  'ire-begin': t('Una volta per riposo, dopo danni subiti: Dadi del Patrono pari ai Favori; il risultato più alto è il numero massimo di creature Ravvicinate.'),
  'ire-resolve': t('Ogni creatura scelta perde 1 PF; nessun nuovo costo.'),
}

/** Privilegi di sottoclasse di Strega e Warlock: un comando, un evento, una ricevuta. */
export function HfSubclassDialog({ pcId, onClose }: { pcId: string; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), combat = useStore((s) => s.combat), campaign = useStore((s) => s.campaign)
  const pc = pcs.find((p) => p.id === pcId), commands = pc ? hfClassCommands(pc) : []
  // un nuovo evento dopo ogni risoluzione: le risposte degli spiriti e gli altri comandi ripetibili restano distinti
  const [kind, setKind] = useState<HfClassCommandKind | ''>(commands[0] ?? ''), [eventId, setEventId] = useState(() => uid('hf-class'))
  const [targets, setTargets] = useState<string[]>([]), [favor, setFavor] = useState(1), [values, setValues] = useState('')
  const [table, setTable] = useState(false), [hope, setHope] = useState(''), [fear, setFear] = useState(''), [adv, setAdv] = useState('')
  const [rangeConfirmed, setRangeConfirmed] = useState(false), [confirmed, setConfirmed] = useState(false), [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null)
  if (!pc || !kind) return <Modal title={t('Privilegi di sottoclasse')} onClose={onClose}><p>{t('Nessun privilegio di sottoclasse con procedura dedicata.')}</p></Modal>
  const party = pcsInPlay(pcs, campaign), trigger = hfClassDamageTrigger(pc), pending = hfClassIrePending(pc)
  const event = kind === 'deadly-vengeance' || kind === 'ire-begin' ? trigger?.eventId : kind === 'ire-resolve' ? pending?.eventId : kind === 'glamour-maintain' ? glamourStoppedEvent(pc) : eventId
  const dice = kind === 'deadly-vengeance' || kind === 'ire-begin'
  const choose = (next: HfClassCommandKind) => { setKind(next); setTargets([]); setValues(''); setFavor(1); setConfirmed(false); setRangeConfirmed(false); setMessage(null) }
  const toggle = (id: string, on: boolean, single = false) => setTargets(single ? (on ? [id] : []) : on ? [...targets, id] : targets.filter((targetId) => targetId !== id))
  function apply() {
    if (!event) return setMessage({ text: t('Nessun evento corrente per questo privilegio.'), ok: false })
    const request: HfClassCommandRequest = { kind: kind as HfClassCommandKind, pcId, eventId: event, confirmed, rangeConfirmed, targetIds: targets,
      ...(dice ? { favor } : {}), ...(dice && values.trim() ? { values: values.trim().split(/[\s,;]+/).map(Number) } : {}),
      ...(SPELL.includes(kind as HfClassCommandKind) && table ? { table: { hope: Number(hope), fear: Number(fear), ...(adv ? { advantageDie: Number(adv) } : {}) } } : {}) }
    let note = ''
    const error = runDomainAction((s) => { const result = resolveHfClassCommand(s.pcs, pcsInPlay(s.pcs, s.campaign), s.combat, request, Math.random, s.campaign, s.fear); note = result.note ?? ''; return result })
    setMessage(error ? { text: error, ok: false } : { text: note || t('Privilegio risolto.'), ok: true })
    if (!error) { setConfirmed(false); setRangeConfirmed(false); setTargets([]); setEventId(uid('hf-class')) }
  }
  return <Modal title={t('Privilegi di sottoclasse · {name}', { name: pc.name })} onClose={onClose} wide><div className="stack">
    <label>{t('Privilegio')}<select aria-label={t('Privilegio di sottoclasse')} value={kind} onChange={(e) => choose(e.target.value as HfClassCommandKind)}>{commands.map((c) => <option key={c} value={c}>{HF_CLASS_COMMAND_NAMES[c]}</option>)}</select></label>
    {HINT[kind] && <p className="muted">{HINT[kind]}</p>}
    {(kind === 'deadly-vengeance' || kind === 'ire-begin') && <small>{trigger ? t('Danno registrato: {damage}, {hp} PF.', { damage: trigger.damage, hp: trigger.hp }) : t('Nessun danno subito registrato: applica prima il danno dalla scheda.')}</small>}
    {kind === 'ire-resolve' && <small>{pending ? t('Risultati [{join}]: fino a {maxTargets} creature.', { join: pending.rolls.join(', '), maxTargets: pending.maxTargets }) : t('Nessuna Ira già tirata.')}</small>}
    {(ALLIES.includes(kind) || ONE_ALLY.includes(kind)) && <fieldset><legend>{ONE_ALLY.includes(kind) ? t('Chi esce dall’area') : t('Alleati nell’area, oltre a te')}</legend>{party.filter((p) => ONE_ALLY.includes(kind) || p.id !== pcId).map((p) => <label key={p.id}><input type={ONE_ALLY.includes(kind) ? 'radio' : 'checkbox'} name="hf-ally" checked={targets.includes(p.id)} onChange={(e) => toggle(p.id, e.target.checked, ONE_ALLY.includes(kind))} />{p.name}</label>)}</fieldset>}
    {(ENEMY.includes(kind) || kind === 'ire-resolve') && <fieldset><legend>{kind === 'ire-resolve' ? t('Creature Ravvicinate che perdono 1 PF') : t('Avversario')}</legend>
      {combat?.adversaries.filter((a) => !a.defeated).map((a) => <label key={a.id}><input type={kind === 'ire-resolve' ? 'checkbox' : 'radio'} name="hf-enemy" checked={targets.includes(a.id)} onChange={(e) => toggle(a.id, e.target.checked, kind !== 'ire-resolve')} />{a.label}</label>)}
      {kind === 'ire-resolve' && party.filter((p) => p.id !== pcId).map((p) => <label key={p.id}><input type="checkbox" checked={targets.includes(p.id)} onChange={(e) => toggle(p.id, e.target.checked)} />{p.name}</label>)}
      {!combat && <small>{t('Nessuno scontro in corso.')}</small>}</fieldset>}
    {dice && <div className="row"><label>{t('Favori da spendere')}<input aria-label={t('Favori da spendere')} type="number" min={1} value={favor} onChange={(e) => setFavor(Number(e.target.value))} /></label><label>{t('Dadi del Patrono al tavolo (d{patronDieSides}, vuoto: app)', { patronDieSides: patronDieSides(pc) })}<input aria-label={t('Dadi del Patrono al tavolo')} value={values} onChange={(e) => setValues(e.target.value)} /></label></div>}
    {SPELL.includes(kind) && <><label><input type="checkbox" checked={table} onChange={(e) => setTable(e.target.checked)} />{t('Dualità del Tiro Incantesimo tirati al tavolo')}</label>
      {table && <div className="row"><label>{t('Speranza')}<input aria-label={t('Speranza del Tiro Incantesimo')} type="number" min={1} max={12} value={hope} onChange={(e) => setHope(e.target.value)} /></label><label>{t('Paura')}<input aria-label={t('Paura del Tiro Incantesimo')} type="number" min={1} max={12} value={fear} onChange={(e) => setFear(e.target.value)} /></label><label>{t('D6 svantaggio (solo se richiesto)')}<input aria-label={t('D6 svantaggio del Tiro Incantesimo')} type="number" min={1} max={6} value={adv} onChange={(e) => setAdv(e.target.value)} /></label></div>}</>}
    <label><input type="checkbox" checked={rangeConfirmed} onChange={(e) => setRangeConfirmed(e.target.checked)} />{t('Confermo portata, area, destinatari e presupposti narrativi')}</label>
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo momento, costo e conseguenze non ancora applicate')}</label>
    <button className="primary" disabled={!confirmed || !rangeConfirmed} onClick={apply}>{t('Paga e risolvi il privilegio')}</button>
    {message && <p role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
  </div></Modal>
}
