import { useState } from 'react'
import { pcsInPlay } from '../../rules/party.ts'
import { DREAD_ADVANCED_CARDS } from '../../rules/dreadCatalog.ts'
import { activateDreadState, DREAD_STATE_NAMES, dreadMasteryAvailable, dreadStateActive, dreadStateProblem, dreadStateTokens, endDreadState, reduceLiminalAttack, resolveDreadWitness, spendDreadArmy, suppressDreadFear, type DreadStateKey, type DreadStateResult } from '../../rules/dreadStates.ts'
import { runDomainAction } from '../../store/domainActions.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { useStore, type State } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export function DreadStateDialog({ pcId, mechanic, onClose }: { pcId: string; mechanic: DreadStateKey; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), campaign = useStore((s) => s.campaign), fear = useStore((s) => s.fear), combat = useStore((s) => s.combat)
  const lastRoll = useStore((s) => s.lastRoll), log = useStore((s) => s.log)
  const [opening] = useState(() => ({ pcId, mechanic, stamp: rollCommandStamp() }))
  const [confirmed, setConfirmed] = useState(false), [targets, setTargets] = useState<string[]>([])
  const [count, setCount] = useState(1), [dice, setDice] = useState(''), [eventId, setEventId] = useState(''), [targetId, setTargetId] = useState('')
  const [problem, setProblem] = useState(''), [report, setReport] = useState('')
  const owner = pcs.find((p) => p.id === pcId), party = pcsInPlay(pcs, campaign), active = !!owner && dreadStateActive(owner, mechanic)
  const tokens = owner ? dreadStateTokens(owner, mechanic) : 0, stateProblem = owner && dreadStateProblem(owner)
  const info = DREAD_ADVANCED_CARDS[mechanic], name = DREAD_STATE_NAMES[mechanic]
  const events = log.filter((e) => !Object.values(DREAD_STATE_NAMES).some((name) => e.text.includes(`${name},`) || e.text.includes(`${name}:`))).slice(0, 50)
  const roll = lastRoll && lastRoll.who === owner?.name && !lastRoll.reaction ? lastRoll : null

  function apply(action: (s: State) => DreadStateResult) {
    if (report) return
    if (opening.pcId !== pcId || opening.mechanic !== mechanic) return setProblem(t('Fonte cambiata: chiudi e riapri la carta.'))
    const changed = rollCommandProblem(opening.stamp)
    if (changed) return setProblem(changed)
    let note = ''
    const issue = runDomainAction((s) => { const result = action(s); note = result.note ?? ''; return result })
    if (issue) setProblem(issue)
    else { setProblem(''); setReport(note || t('Conseguenza registrata una sola volta. Puoi annullarla con Undo.')) }
  }
  const activate = () => apply((s) => {
    const current = s.pcs.find((p) => p.id === pcId), currentRoll = s.lastRoll
    if (mechanic === 'dread-dark-army' && (!currentRoll || currentRoll.reaction || currentRoll.who !== current?.name || currentRoll.ts !== roll?.ts)) return { problem: t('Serve il nuovo Tiro Incantesimo di Armata già risolto; nessun uso applicato.') }
    return activateDreadState(s.pcs, pcsInPlay(s.pcs, s.campaign), pcId, mechanic, { confirmed, fear: s.fear, targetIds: targets, eventId: currentRoll ? `roll:${currentRoll.ts}` : undefined, total: currentRoll?.total, crit: currentRoll?.kind === 'crit' }, s.campaign)
  })
  const witness = () => apply((s) => resolveDreadWitness(s.pcs, pcsInPlay(s.pcs, s.campaign), pcId, { kind: mechanic === 'dread-savor-anguish' ? 'severe' : mechanic === 'dread-invoke-torment' ? 'defeat' : 'spotlight', eventId, targetId, confirmed, near: confirmed }, s.combat, mechanic === 'dread-dread-avatar' ? 1 : undefined))
  const eventFields = <>
    <label className="field">{t('Evento già risolto nel diario')}<select value={eventId} onChange={(e) => { setEventId(e.target.value); setConfirmed(false); setProblem('') }}><option value="">{t('Scegli l’evento…')}</option>{events.map((entry) => <option key={entry.id} value={entry.id}>{entry.text.slice(0, 140)}</option>)}</select></label>
    <small>{t('Seleziona l’evento originario, non la sua conseguenza già registrata. Una nuova apertura non permette di ripeterlo.')}</small>
  </>

  return <Modal title={name} onClose={onClose}>
    {report ? <div className="stack"><p role="status">{report}</p><p>{t('Costi ed effetti sono salvati insieme. Undo ripristina la modifica; per un altro evento chiudi e riapri il comando.')}</p><button onClick={onClose}>{t('Chiudi')}</button></div> : <div className="stack">
      <p>{info.detail}</p>
      {owner ? <p>{owner.name}: {t('{hope} Speranze, Stress {stressMarked}', { hope: owner.hope, stressMarked: owner.stressMarked })}/{owner.stressMax}.{active ? t(' Effetto attivo.') : ''}</p> : <p role="alert">{t('Personaggio non più disponibile.')}</p>}
      {stateProblem && <p role="alert">{stateProblem}</p>}
      {(mechanic === 'dread-liminal-veil' || mechanic === 'dread-dark-army') && <p>{t('Gettoni disponibili:')}{' '}<b>{tokens}</b>{t('. I gettoni non si ricaricano con un cambio di sessione.')}</p>}

      {mechanic === 'dread-liminal-veil' && <>
        {!active && <><label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo l’attivazione: 1 Stress, {fear} gettoni dalla Paura corrente e utilizzo per riposo', { fear })}</label>
        <button disabled={!confirmed || !!stateProblem} onClick={activate}>{t('Attiva Velo Liminale')}</button></>}
        {active && <details><summary>{t('Riduci un attacco già tirato')}</summary><div className="stack">
          {eventFields}<label className="field">{t('Gettoni da spendere')}<input type="number" min={1} max={tokens} step={1} value={count} onChange={(e) => setCount(Number(e.target.value))} /></label>
          <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo l’attacco già tirato contro il possessore e gettoni non ancora spesi per questo evento')}</label>
          <p>{t('Per un attacco dell’app, usa «Reazioni al tiro dell’avversario»: aggiorna il colpo contro il solo possessore e conserva la penalità nei rilanci. Questo comando registra invece un attacco risolto al tavolo; il GM sottrae la penalità, senza annullare un critico naturale.')}</p>
          <button disabled={!confirmed || !eventId} onClick={() => apply((s) => reduceLiminalAttack(s.pcs, pcsInPlay(s.pcs, s.campaign), pcId, { eventId, tokens: count, confirmed }))}>{t('Spendi gettoni e registra la penalità')}</button>
        </div></details>}
      </>}

      {mechanic === 'dread-spectral-mist' && <>
        <fieldset className="stack"><legend>{t('Alleati Ravvicinati')}</legend><small>{t('Il creatore è sempre incluso. Ogni creatura termina la propria incorporeità con la propria azione, attraversando un oggetto solido o a fine scena.')}</small>{party.filter((p) => p.id !== pcId).map((p) => <label key={p.id}><input type="checkbox" checked={targets.includes(p.id)} onChange={(e) => setTargets(e.target.checked ? [...targets, p.id] : targets.filter((id) => id !== p.id))} />{p.name}</label>)}</fieldset>
        <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo alleati entro Ravvicinata e costo di 2 Speranze')}</label>
        <button disabled={!confirmed || !!stateProblem} onClick={activate}>{t('Evoca Foschia Spettrale')}</button>
        <details><summary>{t('Attraversamento di un oggetto solido')}</summary><div className="stack"><p>{t('Conferma l’attraversamento già risolto al tavolo; termina soltanto la fonte di questo creatore.')}</p>{party.map((p) => <button key={p.id} className="small" onClick={() => apply((s) => endDreadState(s.pcs, pcId, mechanic, p.id))}>{t('Termina la Foschia su {name}', { name: p.name })}</button>)}</div></details>
      </>}

      {mechanic === 'dread-dark-army' && <>
        <p>{t('Risolvi prima un normale Tiro Incantesimo contro Difficoltà 14 dal pannello dadi. Il comando registra il successo già risolto, senza assegnare nuovamente Speranza o Paura.')}</p>
        {roll && <p>{t('Ultimo tiro del possessore: {total}', { total: roll.total })}{roll.kind === 'crit' ? t(' · critico') : ''}.</p>}
        {!active && <><label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo che l’ultimo tiro è Armata delle Tenebre e che la sua risoluzione ordinaria è completa')}</label>
        <button disabled={!confirmed || !roll || !!stateProblem} onClick={activate}>{t('Registra evocazione · 8 gettoni')}</button></>}
        {active && <details><summary>{t('Spendi demoni su un danno già determinato')}</summary><div className="stack">
          {eventFields}<label className="field">{t('Gettoni da spendere')}<input type="number" min={1} max={tokens} step={1} value={count} onChange={(e) => setCount(Number(e.target.value))} /></label>
          <label className="field">{t('d8 fisici, separati da spazi (vuoto: tira nell’app)')}<input value={dice} onChange={(e) => setDice(e.target.value)} /></label>
          <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo il danno pertinente e, per il bonus offensivo, il bersaglio entro Prossima')}</label>
          <p>{t('Il registro mostra il totale da aggiungere o sottrarre al danno. Questo comando non riapplica il danno né assegna premi del tiro.')}</p>
          <div className="row">{(['attack', 'defense'] as const).map((mode) => <button key={mode} disabled={!confirmed || !eventId} onClick={() => apply((s) => spendDreadArmy(s.pcs, pcsInPlay(s.pcs, s.campaign), pcId, { eventId, count, mode, confirmed, near: confirmed, dice: dice.trim() ? dice.trim().split(/[\s,;]+/).map(Number) : undefined }))}>{mode === 'attack' ? t('Bonus al danno') : t('Riduzione del danno')}</button>)}</div>
        </div></details>}
      </>}

      {mechanic === 'dread-dread-mastery' && <>
        <p>{owner && dreadMasteryAvailable(owner) ? t('Requisito di quattro carte Terrore in dotazione soddisfatto.') : t('Servono almeno quattro carte Terrore in dotazione, inclusa Padronanza.')}</p>
        <p>{t('Il bonus pari alla Paura va scelto prima dell’azione dal pannello dadi o nella cooperazione e usa la ricarica per riposo. Il secondo beneficio mantiene il risultato con Paura, impedendo soltanto il guadagno di Paura del GM; nella cooperazione puoi sceglierlo durante la conferma dell’esito.')}</p>
        {eventFields}
        <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo un successo con Paura del possessore, già risolto, con una Paura ordinaria da impedire')}</label>
        <button disabled={!confirmed || !eventId} onClick={() => apply((s) => suppressDreadFear(s.pcs, pcsInPlay(s.pcs, s.campaign), pcId, { eventId, success: true, withHope: false, confirmed }, s.campaign))}>{t('Marca 2 Stress e impedisci 1 Paura')}</button>
      </>}

      {mechanic === 'dread-dread-avatar' && <>
        {!active && <><label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo 1 Stress per assumere la forma')}</label>
        <button disabled={!confirmed || !!stateProblem} onClick={activate}>{t('Attiva Avatar del Terrore')}</button></>}
        <p>{t('In forma: {fear}d6 aggiuntivi ai danni con la Paura attuale. Prima di ogni azione costa 1 Speranza; se non pagabile, la forma termina. I premi dell’esito non finanziano questo costo.', { fear })}</p>
        <small>{t('Il pannello Dualità, i tiri cooperativi e i comandi guidati degli incantesimi e di Cartucce pagano il costo prima del tiro. Nei danni del pannello Dualità e della cooperazione i d6 del possessore sono già inclusi. Per gli altri tiri di danno verifica il dettaglio del comando; le azioni risolte fuori da questi comandi richiedono il pagamento manuale prima del tiro.')}</small>
      </>}

      {(mechanic === 'dread-savor-anguish' || mechanic === 'dread-invoke-torment' || mechanic === 'dread-dread-avatar' && active) && <fieldset className="stack"><legend>{t('Registra l’innesco già accaduto')}</legend>
        {eventFields}<label className="field">{t('Avversario coinvolto')}<select value={targetId} onChange={(e) => { setTargetId(e.target.value); setConfirmed(false) }}><option value="">{t('Scegli…')}</option>{combat?.adversaries.map((a) => <option key={a.id} value={a.id}>{a.label}{a.defeated ? t(' · sconfitto') : ''}</option>)}</select></label>
        <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{mechanic === 'dread-savor-anguish' ? t('Confermo danno Grave all’avversario entro Ravvicinata, anche causato da altri') : mechanic === 'dread-invoke-torment' ? t('Confermo l’avversario appena sconfitto entro Ravvicinata, con tutto lo Stress segnato') : t('Confermo Paura già spesa per rendere protagonista questo avversario entro Prossima')}</label>
        <button disabled={!confirmed || !eventId || !targetId} onClick={witness}>{mechanic === 'dread-savor-anguish' ? t('Recupera 1 Stress') : t('Registra 1 Speranza')}</button>
        <small>{t('Il comando supporta gli avversari dello scontro. Altre creature e distanze restano da confermare al tavolo; nessuna seconda spesa di Paura.')}</small>
      </fieldset>}

      {active && <button className="small ghost" onClick={() => apply((s) => endDreadState(s.pcs, pcId, mechanic))}>{t('Termina il tuo effetto')}</button>}
      {problem && <p role="alert" className="callout fear">{problem}</p>}
      <button onClick={onClose}>{t('Annulla')}</button>
    </div>}
  </Modal>
}
