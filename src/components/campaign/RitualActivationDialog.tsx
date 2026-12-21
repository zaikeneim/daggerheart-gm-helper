import { useState } from 'react'
import { uid, useStore } from '../../store/useStore.ts'
import { runRitualAction } from '../../store/ritualActions.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { domainLabel, TRAITS } from '../../rules/constants.ts'
import { challengeAvailable, classRollAdvantage } from '../../rules/classRoll.ts'
import { budgetRitual, emptyRituals, HOPE_DISCOUNT, RITUAL_POWERS, ritualDomains } from '../../rules/rituals.ts'
import { defaultShares, payAndRollRitual, planRitualActivation, registerRitualCatalyst, ritualOutcomeOf, ritualPaidSignature, settleRitual, type RitualActorInput, type RitualActivationRequest } from '../../rules/ritualActivation.ts'
import { outcomeOf, type DualityResult } from '../../rules/dice.ts'
import { dynamicTicks, tickCountdown } from '../../rules/countdown.ts'
import type { LastRoll, PC, TraitKey } from '../../types.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

const actorInput = (id: string, trait: TraitKey = 'agility'): RitualActorInput => ({ id, trait, modifier: 0, advantage: 0, disadvantage: 0, experiences: [] })
const resultLabel = (roll: DualityResult, difficulty: number) => roll.crit ? t('Successo critico') : t('{success} con {withHope}', { success: (roll.success ?? roll.total >= difficulty) ? t('Successo') : t('Fallimento'), withHope: roll.withHope ? t('Speranza') : t('Paura') })

function ActorFields({ pc, value, onChange, lockedTrait, physical, preview }: {
  pc: PC
  value: RitualActorInput
  onChange: (patch: Partial<RitualActorInput>) => void
  lockedTrait: boolean
  physical: boolean
  preview?: { modifier: number; advantage: number; disadvantage: number; hopeDie: number; difficulty: number }
}) {
  const advantages = classRollAdvantage(pc, value.trait)
  const hopeDie = preview?.hopeDie ?? (value.challenge && challengeAvailable(pc) ? 20 : 12)
  return <fieldset className="stack"><legend>{lockedTrait ? t('Celebrante · Tiro Rituale') : t('Co-celebrante · tiro di reazione')} · {pc.name}</legend>
    <div className="fields">
      <label className="field"><span>{t('Tratto di {name}', { name: pc.name })}</span><select value={value.trait} disabled={lockedTrait} onChange={(e) => onChange({ trait: e.target.value as TraitKey })}>{TRAITS.map((trait) => <option key={trait.key} value={trait.key}>{trait.name} ({pc.traits[trait.key] >= 0 ? '+' : ''}{pc.traits[trait.key]})</option>)}</select></label>
      <label className="field">{t('Modificatore aggiuntivo di {name}', { name: pc.name })}<input type="number" min={-100} max={100} step={1} value={value.modifier} onChange={(e) => onChange({ modifier: Number(e.target.value) })} /></label>
      <label className="field">{t('Vantaggi di {name}', { name: pc.name })}<input type="number" min={0} max={10} step={1} value={value.advantage} onChange={(e) => onChange({ advantage: Number(e.target.value) })} /></label>
      <label className="field">{t('Svantaggi di {name}', { name: pc.name })}<input type="number" min={0} max={10} step={1} value={value.disadvantage} onChange={(e) => onChange({ disadvantage: Number(e.target.value) })} /></label>
    </div>
    {lockedTrait && <small>{t('Il tratto è quello annotato sul rituale conosciuto. Aiutare un Alleato (1 Speranza di chi aiuta) vale come un vantaggio.')}</small>}
    {advantages.length > 0 && <label><input type="checkbox" checked={value.classAdvantage !== false} onChange={(e) => onChange({ classAdvantage: e.target.checked })} />{t('Includi i vantaggi di classe di {name}: {join} (non contarli anche sopra)', { name: pc.name, join: advantages.join(', ') })}</label>}
    {challengeAvailable(pc) && <label><input type="checkbox" checked={!!value.challenge} onChange={(e) => onChange({ challenge: e.target.checked })} />{t('Raccogliere la Sfida di {name} · Speranza d20', { name: pc.name })}</label>}
    {pc.experiences.length > 0 && <fieldset className="stack tight"><legend>{t('Esperienze di {name}', { name: pc.name })}</legend><small>{t('Solo se pertinenti: una Speranza per ciascuna. Il bonus è già incluso nel totale mostrato.')}</small>{pc.experiences.map((experience, index) => <label key={index}><input type="checkbox" checked={value.experiences.includes(index)} onChange={(e) => onChange({ experiences: e.target.checked ? [...value.experiences, index] : value.experiences.filter((entry) => entry !== index) })} />{experience.name} ({experience.bonus >= 0 ? '+' : ''}{t('{bonus}) · 1 Speranza', { bonus: experience.bonus })}</label>)}</fieldset>}
    {preview && <p className="callout">{t('Modificatore totale:')}{' '}{preview.modifier >= 0 ? '+' : ''}{t('{modifier} · vantaggi {advantage}, svantaggi {disadvantage} · Speranza d{hopeDie} · Difficoltà {difficulty}', { modifier: preview.modifier, advantage: preview.advantage, disadvantage: preview.disadvantage, hopeDie: preview.hopeDie, difficulty: preview.difficulty })}.</p>}
    {physical && <div className="fields">
      <label className="field">{t('Speranza di {name}', { name: pc.name })}<input type="number" min={1} max={hopeDie} step={1} required value={value.table?.hope || ''} onChange={(e) => onChange({ table: { ...(value.table ?? { hope: 0, fear: 0 }), hope: Number(e.target.value) } })} /></label>
      <label className="field">{t('Paura di {name}', { name: pc.name })}<input type="number" min={1} max={12} step={1} required value={value.table?.fear || ''} onChange={(e) => onChange({ table: { ...(value.table ?? { hope: 0, fear: 0 }), fear: Number(e.target.value) } })} /></label>
      <label className="field">{t('d6 vantaggio o svantaggio di {name}', { name: pc.name })}<input type="number" min={1} max={6} step={1} value={value.table?.advantageDie ?? ''} onChange={(e) => onChange({ table: { hope: 0, fear: 0, ...value.table, advantageDie: e.target.value ? Number(e.target.value) : undefined } })} /><small>{t('Serve se il vantaggio o lo svantaggio effettivo richiede il d6.')}</small></label>
    </div>}
  </fieldset>
}

export function RitualActivationDialog({ ritualId, onClose }: { ritualId: string; onClose: () => void }) {
  const campaign = useStore((s) => s.campaign)
  const allPcs = useStore((s) => s.pcs)
  const countdowns = useStore((s) => s.countdowns)
  const state = campaign.domainRituals ?? emptyRituals()
  const rite = state.rites.find((entry) => entry.id === ritualId)
  const known = state.known.find((entry) => entry.id === rite?.knownId)
  const party = pcsInPlay(allPcs, campaign)
  const lead = allPcs.find((pc) => pc.id === rite?.leadId)
  const others = party.filter((pc) => pc.id !== lead?.id && !pc.dead && !pc.unconscious && pc.hpMarked < pc.hpMax)
  const [coIds, setCoIds] = useState<string[]>([])
  const [customShares, setCustomShares] = useState<number[] | null>(null)
  const [hopeDiscountBy, setHopeDiscountBy] = useState('')
  const [group, setGroup] = useState(false)
  const [reactionDifficulty, setReactionDifficulty] = useState(13)
  const [inputs, setInputs] = useState<Record<string, RitualActorInput>>({})
  const [physical, setPhysical] = useState(false)
  const [catalyst, setCatalyst] = useState<{ ownerId: string; resourceId: string } | null>(null)
  const [catalystConfirmed, setCatalystConfirmed] = useState(false)
  const [catalystOwner, setCatalystOwner] = useState(rite?.leadId ?? '')
  const [catalystName, setCatalystName] = useState(known?.catalyst ?? '')
  const [catalystQuantity, setCatalystQuantity] = useState(1)
  const [anchor, setAnchor] = useState(false)
  const [anchorLimit, setAnchorLimit] = useState<number | ''>('')
  const [anchorDescription, setAnchorDescription] = useState('')
  const [anchorConfirmed, setAnchorConfirmed] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [failureChoice, setFailureChoice] = useState<'a' | 'b' | undefined>()
  const [manualOrdinary, setManualOrdinary] = useState(false)
  const [clockIds, setClockIds] = useState<string[]>([])
  const [problem, setProblem] = useState('')
  const title = t('Attivazione del rito · {name}', { name: rite?.name ?? t('rito non disponibile') })
  if (!rite) return <Modal title={title} onClose={onClose}><p role="alert">{t('Questo rito non è più disponibile.')}</p></Modal>
  if (!state.enabled) return <Modal title={title} onClose={onClose}><p role="alert">{t('I Rituali di Dominio sono disattivati. Riattivali per continuare; i dati restano conservati.')}</p></Modal>

  const difficulty = RITUAL_POWERS[rite.power].difficulty
  const candidates = others.filter((pc) => ritualDomains(pc).includes(rite.domain))
  const helpers = others.filter((pc) => !ritualDomains(pc).includes(rite.domain))
  const ids = [rite.leadId, ...coIds]
  const expected = lead ? budgetRitual(lead, rite, !!catalyst, coIds.length, anchor && anchorLimit !== '' ? anchorLimit : undefined).plan : undefined
  const expectedStress = expected ? Math.max(1, expected.stress - (hopeDiscountBy ? 1 : 0)) : 1
  const shares = customShares && customShares.length === ids.length ? customShares : defaultShares(expectedStress, coIds.length)
  const inputFor = (id: string, trait?: TraitKey) => ({ ...(inputs[id] ?? actorInput(id)), id, ...(trait ? { trait } : {}) })
  const setInput = (id: string) => (patch: Partial<RitualActorInput>) => setInputs((current) => ({ ...current, [id]: { ...(current[id] ?? actorInput(id)), ...patch } }))
  const rollers = group ? ids : [rite.leadId]
  const actors = rollers.map((id, i) => { const input = inputFor(id, i === 0 ? known?.trait : undefined); return { ...input, table: physical ? input.table ?? { hope: 0, fear: 0 } : undefined } })
  const request: RitualActivationRequest = {
    coIds, shares, ...(hopeDiscountBy ? { hopeDiscountBy } : {}), group: group && coIds.length > 0, reactionDifficulty,
    catalyst: catalyst ? { ...catalyst, confirmed: catalystConfirmed } : undefined,
    anchor: anchor ? { limit: anchorLimit === '' ? 0 : anchorLimit, description: anchorDescription, confirmed: anchorConfirmed } : undefined,
    confirmed, actors,
  }
  // la verifica dei dadi fisici resta al pagamento; la previsione non tira né spende
  const preview = rite.status === 'ready' ? planRitualActivation(state, allPcs, ritualId, { ...request, confirmed: true, actors: actors.map((entry) => ({ ...entry, table: undefined })) }, campaign) : undefined
  const plan = preview?.plan
  const catalysts = party.flatMap((pc) => (pc.resources ?? []).filter((resource) => resource.id.startsWith('ritual:catalyst:') && resource.source === 'Rituali: catalizzatore' && resource.current > 0).map((resource) => ({ ownerId: pc.id, resourceId: resource.id, ownerName: pc.name, name: resource.name, quantity: resource.current })))
  const pending = rite.pending
  const stale = !!pending && ritualPaidSignature(allPcs, [pending.leadId, ...pending.coIds]) !== pending.paidSignature
  const final = pending?.rolls[0]
  const outcome = final ? ritualOutcomeOf(final, difficulty) : undefined
  const failed = !!outcome?.startsWith('failure')
  const nameOf = (id: string) => allPcs.find((pc) => pc.id === id)?.name ?? t('Partecipante')

  return <Modal title={title} onClose={onClose} wide>
    <div className="stack">
      {rite.status === 'ready' && <>
        <p className="callout">{t('Tiro Rituale contro Difficoltà {difficulty}. Lo Stress si paga subito prima del tiro e resta segnato anche se il rito fallisce: pagamento e dadi vengono salvati insieme.', { difficulty })}</p>
        <form className="stack" onSubmit={(e) => {
          e.preventDefault()
          const issue = runRitualAction((s) => payAndRollRitual(s.campaign.domainRituals ?? emptyRituals(), s.pcs, ritualId, request, undefined, s.campaign))
          setProblem(issue ?? '')
          if (!issue) { setFailureChoice(undefined); setManualOrdinary(false) }
        }}>
          <fieldset className="stack"><legend>{t('Co-celebranti · Dominio {domainLabel}', { domainLabel: domainLabel(rite.domain) })}</legend>
            <small>{t('Un co-celebrante ha lo stesso Dominio, non deve conoscere il rituale e paga almeno 1 Stress. Ognuno allarga il limite di 1, fino a +2.')}</small>
            {candidates.length === 0 && <p className="muted">{t('Nessun altro PG presente ha il Dominio {domainLabel}', { domainLabel: domainLabel(rite.domain) })}.</p>}
            {candidates.map((pc) => <label key={pc.id}><input type="checkbox" checked={coIds.includes(pc.id)} onChange={(e) => { setCoIds(e.target.checked ? [...coIds, pc.id] : coIds.filter((id) => id !== pc.id)); setCustomShares(null); if (!e.target.checked && hopeDiscountBy === pc.id) setHopeDiscountBy('') }} />{t('Co-celebrante: {name} · Stress libero {max}', { name: pc.name, max: Math.max(0, pc.stressMax - pc.stressMarked) })}</label>)}
            {helpers.length > 0 && <small>{t('Senza il Dominio ({join}) si aiuta con azioni di preparazione o Aiutare un Alleato, senza pagare Stress.', { join: helpers.map((pc) => pc.name).join(', ') })}</small>}
            {coIds.length > 0 && <label><input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} />{t('Tiro d’Azione di Gruppo: ogni co-celebrante fa una reazione, +1 al Tiro Rituale se riesce, −1 se fallisce')}</label>}
            {group && coIds.length > 0 && <label className="field">{t('Difficoltà delle reazioni dei co-celebranti')}<input type="number" min={1} max={40} step={1} value={reactionDifficulty} onChange={(e) => setReactionDifficulty(Number(e.target.value))} /></label>}
          </fieldset>
          <fieldset className="stack"><legend>{t('Stress del rito · {expectedStress} in totale', { expectedStress })}</legend>
            <div className="fields">{ids.map((id, i) => <label className="field" key={id}>{t('Stress pagato da {nameOf}', { nameOf: nameOf(id) })}<input type="number" min={1} max={20} step={1} value={shares[i]} onChange={(e) => { const next = [...shares]; next[i] = Number(e.target.value); setCustomShares(next) }} /></label>)}</div>
            <label className="field"><span>{t('Riduzione con la Speranza')}</span><select value={hopeDiscountBy} onChange={(e) => { setHopeDiscountBy(e.target.value); setCustomShares(null) }}><option value="">{t('Nessuna')}</option>{ids.map((id) => <option key={id} value={id}>{t('{nameOf} spende {HOPE_DISCOUNT} Speranze: −1 Stress', { nameOf: nameOf(id), HOPE_DISCOUNT })}</option>)}</select></label>
            <small>{t('Una sola volta per rito, mai sotto 1 Stress. Chi non ha caselle Stress libere per la propria quota non può pagarla: lo Stress del rito non diventa PF.')}</small>
          </fieldset>
          <fieldset className="stack"><legend>{t('Catalizzatore')}</legend>
            <label className="field"><span>{t('Catalizzatore disponibile')}</span><select value={catalyst ? JSON.stringify([catalyst.ownerId, catalyst.resourceId]) : ''} onChange={(e) => {
              const entry = catalysts.find((candidate) => JSON.stringify([candidate.ownerId, candidate.resourceId]) === e.target.value)
              setCatalyst(entry ? { ownerId: entry.ownerId, resourceId: entry.resourceId } : null); setCatalystConfirmed(false); setCustomShares(null)
            }}><option value="">{t('Nessun catalizzatore')}</option>{catalysts.map((entry) => <option key={JSON.stringify([entry.ownerId, entry.resourceId])} value={JSON.stringify([entry.ownerId, entry.resourceId])}>{entry.name} · {t('{ownerName} · disponibili {quantity}', { ownerName: entry.ownerName, quantity: entry.quantity })}</option>)}</select></label>
            {catalyst && <label><input type="checkbox" required checked={catalystConfirmed} onChange={(e) => setCatalystConfirmed(e.target.checked)} />{t('Il catalizzatore è raro, specifico per questo effetto e verrà consumato')}</label>}
            <small>{t('Uno solo per rito: dimezza il Peso (per eccesso) prima del limite e dello Stress. Non tocca Difficoltà né Conti.')}</small>
            <details><summary>{t('Registra un catalizzatore trovato nella storia')}</summary><div className="stack">
              <label className="field"><span>{t('Proprietario del catalizzatore')}</span><select value={catalystOwner} onChange={(e) => setCatalystOwner(e.target.value)}><option value="">{t('Scegli…')}</option>{party.map((pc) => <option key={pc.id} value={pc.id}>{pc.name}</option>)}</select></label>
              <label className="field">{t('Nome del catalizzatore')}<input value={catalystName} onChange={(e) => setCatalystName(e.target.value)} /></label>
              <label className="field">{t('Quantità del catalizzatore')}<input type="number" min={1} max={100} step={1} value={catalystQuantity} onChange={(e) => setCatalystQuantity(Number(e.target.value))} /></label>
              <button type="button" className="small" onClick={() => {
                const id = uid('catalyst')
                const issue = runRitualAction((s) => {
                  if (!pcsInPlay(s.pcs, s.campaign).some((pc) => pc.id === catalystOwner)) return { problem: t('Il proprietario deve essere nel gruppo dell’avventura.') }
                  const result = registerRitualCatalyst(s.pcs, catalystOwner, catalystName, catalystQuantity, id)
                  return result.pcs ? { state: s.campaign.domainRituals ?? emptyRituals(), pcs: result.pcs, note: t('Registrato catalizzatore rituale: {catalystName} ({catalystQuantity}).', { catalystName, catalystQuantity }) } : result
                })
                setProblem(issue ?? '')
                if (!issue) setCatalystName('')
              }}>{t('Registra catalizzatore')}</button>
            </div></details>
          </fieldset>
          <fieldset className="stack"><legend>{t('Ancoraggio')}</legend>
            <label><input type="checkbox" checked={anchor} onChange={(e) => { setAnchor(e.target.checked); setAnchorConfirmed(false) }} />{t('Usa un Ancoraggio autorizzato dal GM')}</label>
            {anchor && <><label className="field">{t('Peso massimo autorizzato dall’Ancoraggio')}<input type="number" min={1} step={1} required value={anchorLimit} onChange={(e) => setAnchorLimit(e.target.value ? Number(e.target.value) : '')} /></label><label className="field">{t('Descrizione dell’Ancoraggio')}<textarea rows={2} required value={anchorDescription} onChange={(e) => setAnchorDescription(e.target.value)} placeholder={t('Luogo di potere, patto con uno spirito, congegno antico, impresa preparatoria')} /></label><label><input type="checkbox" required checked={anchorConfirmed} onChange={(e) => setAnchorConfirmed(e.target.checked)} />{t('Il GM autorizza questo margine per il singolo rito')}</label><small>{t('L’Ancoraggio supera soltanto il limite di canalizzazione: non riduce Peso, Stress, Difficoltà o tempi.')}</small></>}
          </fieldset>
          <label><input type="checkbox" checked={physical} onChange={(e) => setPhysical(e.target.checked)} />{t('Usa dadi fisici al tavolo')}</label>
          {lead && <ActorFields pc={lead} value={actors[0]} onChange={setInput(lead.id)} lockedTrait physical={physical} preview={plan?.preview.find((entry) => entry.id === lead.id)} />}
          {group && coIds.map((id, i) => { const pc = allPcs.find((p) => p.id === id); return pc ? <ActorFields key={id} pc={pc} value={actors[i + 1]} onChange={setInput(id)} lockedTrait={false} physical={physical} preview={plan?.preview.find((entry) => entry.id === id)} /> : null })}
          <section className="callout stack" aria-label={t('Costi del rito')}><b>{t('Costi prima del tiro')}</b>
            {plan ? <><p>{t('Peso {baseWeight}', { baseWeight: plan.budget.baseWeight })}{plan.budget.weight !== plan.budget.baseWeight ? t(' → {weight}', { weight: plan.budget.weight }) : ''}{' '}{t('· limite {limit} ({tierLimit} del Rango {tier}', { limit: plan.budget.limit, tierLimit: plan.budget.tierLimit, tier: plan.budget.tier })}{plan.budget.chorus ? t(' + Coro {chorus}', { chorus: plan.budget.chorus }) : ''}){anchor ? t(', Ancoraggio fino a {anchorLimit}', { anchorLimit }) : ''} · {t('{stress} Stress · Difficoltà {difficulty}', { stress: plan.stress, difficulty: plan.budget.difficulty })}.</p>{plan.allocations.map((allocation) => <p key={allocation.id}>{nameOf(allocation.id)}: {t('{stress} Stress e {hope} Speranze.', { stress: allocation.stress, hope: allocation.hope })}</p>)}{catalyst && <p>{t('{catalystName}: se ne consuma una unità.', { catalystName: plan.catalystName })}</p>}{catalyst && !plan.budget.catalystUseful && <p>{t('Il catalizzatore non abbassa lo Stress e non serve a stare nel limite: puoi conservarlo per un’occasione migliore.')}</p>}</> : <p>{preview?.problem ?? t('Completa le scelte per verificare i costi.')}</p>}
          </section>
          <label className="callout"><input type="checkbox" checked={confirmed} required onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo la nuova azione di attivazione del celebrante, i preparativi descritti e le catastrofi annunciate')}</label>
          <button className="primary" type="submit" disabled={!plan || !confirmed}>{t('Paga e fai il Tiro Rituale')}</button>
        </form>
      </>}
      {rite.status === 'rolled' && pending && final && outcome && <section className="stack">
        <h4>{t('Risultato salvato')}</h4>
        <p className="callout">{t('Attivazione già pagata: Peso {weight}, {stress} Stress', { weight: pending.weight, stress: pending.stress })}{pending.catalystName ? t(', catalizzatore {catalystName} consumato', { catalystName: pending.catalystName }) : ''}{t('. La conferma conserva questi dadi e questi costi.')}</p>
        <div className="card stack tight"><b>{nameOf(pending.leadId)}: {final.total} · {resultLabel(final, difficulty)}</b><small>{t('Speranza {hope}, Paura {fear} · modificatore', { hope: final.hope, fear: final.fear })}{' '}{final.modifier >= 0 ? '+' : ''}{t('{modifier} · d6 applicato {advantageApplied}', { modifier: final.modifier, advantageApplied: final.advantageApplied })}.</small></div>
        {pending.group && pending.coIds.map((id, i) => { const r = pending.rolls[i + 1]; return <small key={id}>{t('{nameOf}: reazione {total} contro {reactionDifficulty}', { nameOf: nameOf(id), total: r.total, reactionDifficulty: pending.reactionDifficulty })} · {r.success ? '+1' : '−1'}</small> })}
        <div className="callout">
          <b>{resultLabel(final, difficulty)}</b>
          {!failed && <p>{rite.intent}</p>}
          {outcome === 'crit' && <p>{t('+1 Speranza e 1 Stress liberato, come da regole base; il GM può descrivere una manifestazione memorabile.')}</p>}
          {outcome === 'successFear' && <p>{t('Il GM prende 1 Paura e introduce una complicazione separata:')}{' '}{rite.fearComplication.trim() || t('la decide il GM, senza spendere Paura')}.</p>}
          {failed && <p>{t('Il rito si altera in modo catastrofico ma proporzionato. Contraccolpo solo se la catastrofe colpisce fisicamente: {backlash}', { backlash: RITUAL_POWERS[rite.power].backlash })}.</p>}
        </div>
        {failed && <fieldset className="stack"><legend>{final.withHope ? t('Il giocatore sceglie la catastrofe (+1 Speranza)') : t('Il GM sceglie la catastrofe (+1 Paura)')}</legend><label><input type="radio" name="ritual-failure" value="a" checked={failureChoice === 'a'} onChange={() => setFailureChoice('a')} />{t('Catastrofe A: {failureA}', { failureA: rite.failureA })}</label><label><input type="radio" name="ritual-failure" value="b" checked={failureChoice === 'b'} onChange={() => setFailureChoice('b')} />{t('Catastrofe B: {failureB}', { failureB: rite.failureB })}</label></fieldset>}
        {stale && <p role="status" className="callout fear">{t('Le schede dei partecipanti sono cambiate dopo il pagamento. Risolvi gli effetti ordinari al tavolo, poi conferma la modalità manuale qui sotto per registrare soltanto l’esito narrativo.')}</p>}
        <label><input type="checkbox" checked={manualOrdinary} onChange={(e) => setManualOrdinary(e.target.checked)} />{t('Effetti ordinari già risolti al tavolo: registro soltanto l’esito narrativo, senza Speranza, Paura o Stress automatici')}</label>
        <details><summary>{t('Conti da avanzare una sola volta')}</summary>
          {manualOrdinary ? <p>{t('Con la conferma manuale i Conti si avanzano al tavolo.')}</p> : <p>{t('Il Tiro Rituale conta come una sola azione. Ogni Conto selezionato avanza una volta secondo l’esito.')}</p>}
          <fieldset className="plain stack tight" disabled={manualOrdinary}>{countdowns.map((countdown) => <label className="row" key={countdown.id}><input type="checkbox" checked={clockIds.includes(countdown.id)} onChange={(e) => setClockIds(e.target.checked ? [...clockIds, countdown.id] : clockIds.filter((id) => id !== countdown.id))} />{countdown.name}</label>)}</fieldset>
          {countdowns.length === 0 && <small>{t('Nessun Conto disponibile.')}</small>}
        </details>
        {pending.notes.length > 0 && <details><summary>{t('Annotazioni dell’attivazione')}</summary><ul>{pending.notes.map((note, index) => <li key={index}>{note}</li>)}</ul></details>}
        <button className="primary" disabled={failed && !failureChoice || stale && !manualOrdinary} onClick={() => {
          setProblem(runRitualAction((s) => {
            const saved = s.campaign.domainRituals?.rites.find((entry) => entry.id === ritualId)?.pending
            const roll = saved?.rolls[0]
            if (!saved || !roll) return { problem: t('Il risultato rituale salvato non è più disponibile.') }
            const result = settleRitual(s.campaign.domainRituals ?? emptyRituals(), s.pcs, ritualId, failed ? failureChoice : undefined, manualOrdinary, undefined, s.campaign)
            if (!result.state) return result
            const lastRoll: LastRoll = {
              who: s.pcs.find((pc) => pc.id === saved.leadId)?.name ?? t('Rituale'),
              total: roll.total, hope: roll.hope, fear: roll.fear,
              kind: roll.crit ? 'crit' : roll.withHope ? 'hope' : 'fear',
              label: t('Tiro Rituale'), reaction: false, ts: Date.now(),
            }
            const clockOutcome = outcomeOf(!!roll.success, roll.withHope, roll.crit)
            return { ...result, lastRoll, ...(!manualOrdinary ? { countdowns: s.countdowns.map((countdown) => clockIds.includes(countdown.id) ? tickCountdown(countdown, dynamicTicks(countdown, clockOutcome)).countdown : countdown) } : {}) }
          }) ?? '')
        }}>{t('Conferma esito')}</button>
      </section>}
      {rite.status === 'resolved' && rite.resolution && <section className="callout"><b>{t('Rito risolto')}</b><p style={{ whiteSpace: 'pre-wrap' }}>{rite.resolution.text}</p><button onClick={onClose}>{t('Torna ai rituali')}</button></section>}
      {(rite.status === 'preparing' || rite.status === 'abandoned') && <p role="alert">{t('Il rito non è pronto per l’attivazione.')}</p>}
      {problem && <p role="alert" className="callout fear">{problem}</p>}
    </div>
  </Modal>
}
