import { useRef, useState } from 'react'
import { sanitizeCoreCardState, type CoreCardActionResult, type CoreCardRequest, type CoreCardEvent, type CoreCardReaction } from '../../rules/coreCardActions.ts'
import { isCoreCard, type CoreCardKey } from '../../rules/coreCardRules.ts'
import { applyCoreCardAction, applyCoreCardEvent } from '../../store/coreCardActions.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { useUndo } from '../../store/undo.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { Field, Modal } from '../common.tsx'
import type { Resistance } from '../../rules/damage.ts'
import { traitLabel } from '../../i18n/labels.ts'
import { t } from '../../i18n/i18n.ts'

type ManualAction = 'ManualAction' | 'ManualSigilDamage' | 'ManualSummonHit'
type Action = CoreCardRequest['kind'] | ManualAction
const ACTIONS: Record<Action, string> = {
  HealingHands: t('Curare con Mani Guaritrici'), Counterspell: t('Risolvere Contromagia'), SigilActivate: t('Applicare il Sigillo'), SigilSpend: t('Spendere i dadi del Sigillo'), FlightActivate: t('Attivare Volare'), InvisibilityActivate: t('Rendere invisibile'), ZoneActivate: t('Creare l’Aura di Protezione'), ZoneReduce: t('Ridurre un danno con l’Aura'), ZoneOccupants: t('Aggiornare chi è nell’Aura'), SafeHavenActivate: t('Entrare nel Rifugio Sicuro'), EndOngoing: t('Terminare l’effetto'), UnionActivate: t('Creare l’Unione Trascendente'), ClarityActivate: t('Creare Lucidità Condivisa'), LinkTransfer: t('Riassegnare PF o Stress ancora da segnare'), ChainLightning: t('Risolvere Fulmine a Catena'), SplinteringStrike: t('Distribuire Colpo Frammentante'), DeathRun: t('Risolvere Corsa di Morte'), SummonActivate: t('Evocare'), SummonAttack: t('Attaccare con l’evocazione'), SummonDissolve: t('Dissolvere l’evocazione'), FamiliarDamage: t('Aggiungere il danno del famiglio'), FamiliarSight: t('Vedere attraverso il famiglio'), MasteryArcanaSwap: t('Scambiare i Dadi Dualità del tavolo'), MasteryCodexBonus: t('Aggiungere Competenza al Tiro Incantesimo'), MasteryCodexSwap: t('Scambiare la Padronanza con la riserva'), MasteryGracePay: t('Pagare un costo Stress con l’Armatura'), MasteryGraceConvert: t('Infliggere Stress invece di PF'), MasteryMidnightHope: t('Ottenere Speranza invece della Paura del GM'), MasteryMidnightDamage: t('Aggiungere il Dado Paura al danno'), MasterySageDouble: t('Raddoppiare un tratto per questo tiro'), MasterySageNatural: t('Tirare un incantesimo in ambiente naturale'), MasterySplendor: t('Sostituire PF con Speranza o Stress'), MasteryValorRepair: t('Riparare Armatura dopo PF subiti'),
  ManualAction: t('Azione risolta al tavolo (non registrata nell’app)'), ManualSigilDamage: t('Danno inflitto dall’avversario segnato (risolto al tavolo)'), ManualSummonHit: t('Evocazione bersagliata al tavolo (non registrata nell’app)'),
}
const CARD_ACTIONS: Partial<Record<CoreCardKey, CoreCardRequest['kind'][]>> = {
  healingHands: ['HealingHands'], counterspell: ['Counterspell'], sigilOfRetribution: ['SigilActivate', 'SigilSpend', 'EndOngoing'], flight: ['FlightActivate', 'EndOngoing'], invisibility: ['InvisibilityActivate', 'EndOngoing'], zoneOfProtection: ['ZoneActivate', 'ZoneReduce', 'ZoneOccupants', 'EndOngoing'], safeHaven: ['SafeHavenActivate', 'EndOngoing'], transcendentUnion: ['UnionActivate', 'LinkTransfer', 'EndOngoing'], bookOfVyola: ['ClarityActivate', 'LinkTransfer', 'EndOngoing'], chainLightning: ['ChainLightning'], splinteringStrike: ['SplinteringStrike'], deathRun: ['DeathRun'], bookOfExota: ['SummonActivate', 'SummonAttack', 'SummonDissolve'], midnightSpirit: ['SummonActivate', 'SummonAttack', 'SummonDissolve'], naturalFamiliar: ['SummonActivate', 'FamiliarDamage', 'FamiliarSight', 'SummonDissolve'], arcanaTouched: ['MasteryArcanaSwap'], codexTouched: ['MasteryCodexBonus', 'MasteryCodexSwap'], graceTouched: ['MasteryGracePay', 'MasteryGraceConvert'], midnightTouched: ['MasteryMidnightHope', 'MasteryMidnightDamage'], sageTouched: ['MasterySageDouble', 'MasterySageNatural'], splendorTouched: ['MasterySplendor'], valorTouched: ['MasteryValorRepair'],
}
const MAINTENANCE = ['SigilSpend', 'ZoneReduce', 'ZoneOccupants', 'EndOngoing', 'LinkTransfer', 'SummonAttack', 'SummonDissolve', 'FamiliarDamage', 'FamiliarSight']
const ONGOING_ACTIONS = ['SigilSpend', 'ZoneReduce', 'ZoneOccupants', 'EndOngoing', 'LinkTransfer']
const SUMMON_ACTIONS = ['SummonAttack', 'SummonDissolve', 'FamiliarDamage', 'FamiliarSight']
const ONGOING_NAMES = { sigil: t('Sigillo del Castigo'), flight: t('Volare'), invisibility: t('Invisibilità'), zone: t('Aura di Protezione'), union: t('Unione Trascendente'), clarity: t('Lucidità Condivisa'), safeHaven: t('Rifugio Sicuro') }
const SUMMON_NAMES = { construct: t('Costrutto'), midnightSpirit: t('Spirito di Mezzanotte'), naturalFamiliar: t('Famiglio della Natura') }
interface DamageRow { id: string; resistance: Resistance; wave: string; reaction: '' | 'passed' | 'failed'; amount: string; extraDie: string; removeIndex: string }
const number = (value: string) => value.trim() ? Number(value) : NaN
const diceOf = (value: string) => value.trim() ? value.trim().split(/[\s,;]+/).map(Number) : []

function Reaction({ reaction }: { reaction?: CoreCardReaction }) {
  if (!reaction) return null
  return <div className="callout stack tight" aria-label={t('Risultato da applicare al tavolo')}>
    {reaction.damageReduction !== undefined && <p>{t('Riduci di')}{' '}<b>{reaction.damageReduction}</b>{' '}{t('il danno del tavolo, prima delle soglie.')}</p>}
    {reaction.extraDamage !== undefined && <p>{t('Aggiungi')}{' '}<b>{reaction.extraDamage}</b>{' '}{t('al danno del tavolo.')}</p>}
    {reaction.spellcastBonus !== undefined && <p>{t('Aggiungi')}{' '}<b>+{reaction.spellcastBonus}</b>{' '}{t('soltanto al Tiro Incantesimo corrente.')}</p>}
    {reaction.traitBonus && <p>{t('Aggiungi')}{' '}<b>{reaction.traitBonus.amount >= 0 ? '+' : ''}{reaction.traitBonus.amount}</b> a {t('{traitLabel} soltanto per questo tiro.', { traitLabel: traitLabel(reaction.traitBonus.trait) })}</p>}
    {reaction.duality && <p>{t('Dadi del tavolo dopo lo scambio:')}{' '}<b>{t('Speranza {hope}', { hope: reaction.duality.hope })}</b>, <b>{t('Paura {fear}', { fear: reaction.duality.fear })}</b>{t('. Applica le conseguenze di questi risultati.')}</p>}
    {reaction.cancelHp !== undefined && <p>{t('Evita')}{' '}<b>{t('{cancelHp} PF', { cancelHp: reaction.cancelHp })}</b>{' '}{t('ancora da segnare. Il costo alternativo è già registrato.')}</p>}
    {reaction.redirected && <p>{t('Già assegnati')}{' '}<b>{reaction.redirected.amount} {reaction.redirected.track === 'hp' ? t('PF') : t('Stress')}</b>{' '}{t('al destinatario scelto. Non segnarli anche sul destinatario originale.')}</p>}
  </div>
}

function CoreCardDialog({ pcId, cardId, cardKey, onClose, inline = false }: { pcId: string; cardId: string; cardKey: CoreCardKey; onClose: () => void; inline?: boolean }) {
  // La conferma dipende dall'intero tavolo, compresi Paura, log e campagna attiva.
  const table = useStore(), { pcs, combat } = table
  const campaignId = useRef(table.activeCampaignId)
  const confirmationRef = useRef<HTMLInputElement>(null)
  const pc = pcs.find((p) => p.id === pcId), card = pc?.domainCards.find((entry) => entry.id === cardId)
  const ownState = sanitizeCoreCardState(pc?.coreCards, pcId), ongoing = ownState.ongoing.find((entry) => entry.cardId === cardId), summon = ownState.summons.find((entry) => entry.cardId === cardId)
  const available: Action[] = (CARD_ACTIONS[cardKey] ?? []).filter((action) => (card?.inLoadout || MAINTENANCE.includes(action)) && (!ONGOING_ACTIONS.includes(action) || !!ongoing) && (!SUMMON_ACTIONS.includes(action) || !!summon))
  if (ongoing && ['flight', 'invisibility'].includes(ongoing.kind)) available.push('ManualAction')
  if (ongoing?.kind === 'sigil') available.push('ManualSigilDamage')
  if (summon) available.push('ManualSummonHit')
  const [selectedAction, setAction] = useState<Action>(() => available[0] ?? 'EndOngoing')
  const action = available.includes(selectedAction) ? selectedAction : available[0]
  const [expected, setExpected] = useState(rollCommandStamp), eventId = useRef(uid('core-card-event'))
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState(''), [result, setResult] = useState<CoreCardActionResult | null>(null)
  const [reloading, setReloading] = useState(false), [reviewed, setReviewed] = useState(false), [rejectedTable, setRejectedTable] = useState(false)
  const needsReview = rejectedTable || expected !== rollCommandStamp()
  const tableProblem = needsReview ? problem || t('Tavolo modificato dopo l’apertura. Rivedi le scelte: nessun costo applicato.') : ''
  const [success, setSuccess] = useState(''), [targetId, setTarget] = useState(''), [targetIds, setTargets] = useState<string[]>([]), [enemyId, setEnemy] = useState('')
  const [fromId, setFrom] = useState(''), [toId, setTo] = useState(''), [amount, setAmount] = useState(''), [track, setTrack] = useState<'hp' | 'stress'>('stress')
  const [dice, setDice] = useState(''), [rollInApp, setRollInApp] = useState(false), [crit, setCrit] = useState(false), [flying, setFlying] = useState(false), [zoneId, setZone] = useState('')
  const [choice, setChoice] = useState('hp'), [trait, setTrait] = useState<'agility' | 'instinct'>('agility'), [hopeDie, setHopeDie] = useState(''), [fearDie, setFearDie] = useState(''), [alreadyFear, setAlreadyFear] = useState(false), [replacementId, setReplacement] = useState('')
  const [rows, setRows] = useState<DamageRow[]>([]), [noHit, setNoHit] = useState(false), [damagePool, setDamagePool] = useState(''), [dieSides, setDieSides] = useState('6'), [bonus, setBonus] = useState('0')
  const living = pcs.filter((p) => !p.dead), enemies = combat?.adversaries.filter((enemy) => !enemy.defeated) ?? []
  const linked = ongoing ? living.filter((p) => ongoing.targetIds.includes(p.id)) : []
  const numeric = (label: string, value: string, update: (value: string) => void, min = 0, max = 100000) => <Field label={label}><input type="number" step={1} min={min} max={max} value={value} onChange={(e) => update(e.target.value)} /></Field>
  const pcSelect = (label: string, value: string, update: (value: string) => void, candidates = living) => <Field label={label}><select value={value} onChange={(e) => update(e.target.value)}><option value="">{t('Scegli un personaggio')}</option>{candidates.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
  const enemySelect = <Field label={t('Avversario')}><select value={enemyId} onChange={(e) => setEnemy(e.target.value)}><option value="">{t('Scegli un avversario')}</option>{enemies.map((enemy) => <option key={enemy.id} value={enemy.id}>{enemy.label}</option>)}</select></Field>
  const rowPatch = (id: string, patch: Partial<DamageRow>) => setRows(rows.map((row) => row.id === id ? { ...row, ...patch } : row))
  const physicalSuccess = () => { if (!['success', 'failure'].includes(success)) throw new Error(t('Indica se il tiro risolto al tavolo è riuscito o fallito.')); return success === 'success' }
  const optionalDice = () => rollInApp ? undefined : diceOf(dice)
  const buildRequest = (): CoreCardRequest => {
    const base = { ownerId: pcId, cardId, eventId: eventId.current, confirmed }
    switch (action) {
      case 'HealingHands': return { ...base, kind: action, targetId, success: physicalSuccess(), choice: choice === 'stress' ? 'stress' : 'hp' }
      case 'Counterspell': case 'FlightActivate': return { ...base, kind: action, success: physicalSuccess() }
      case 'InvisibilityActivate': return { ...base, kind: action, targetId, success: physicalSuccess() }
      case 'SigilActivate': return { ...base, kind: action, enemyId }
      case 'SigilSpend': return { ...base, kind: action, ongoingId: ongoing?.id ?? '', enemyId: ongoing?.enemyId ?? '', dice: optionalDice(), crit }
      case 'ZoneActivate': return { ...base, kind: action, targetIds, success: physicalSuccess() }
      case 'ZoneOccupants': return { ...base, kind: action, ongoingId: ongoing?.id ?? '', targetIds }
      case 'ZoneReduce': return { ...base, kind: action, ongoingId: ongoing?.id ?? '', targetId, amount: number(amount) }
      case 'UnionActivate': case 'ClarityActivate': return { ...base, kind: action, targetIds }
      case 'SafeHavenActivate': return { ...base, kind: action }
      case 'EndOngoing': return { ...base, kind: action, ongoingId: ongoing?.id ?? '' }
      case 'LinkTransfer': return { ...base, kind: action, ongoingId: ongoing?.id ?? '', fromId, toId, amount: number(amount), track }
      case 'ChainLightning': {
        if (!rows.length && !noHit) throw new Error(t('Scegli i bersagli colpiti oppure conferma che nessun bersaglio è stato colpito.'))
        if (noHit) return { ...base, kind: action, waves: [] }
        if (rows.some((row) => !row.reaction)) throw new Error(t('Indica la reazione di ogni bersaglio del fulmine.'))
        const waves: Extract<CoreCardRequest, { kind: 'ChainLightning' }>['waves'] = []
        for (const row of rows) {
          const wave = number(row.wave)
          if (!Number.isSafeInteger(wave) || wave < 1 || wave > 50) throw new Error(t('Ogni ondata deve avere un numero intero da 1 a 50.'))
          while (waves.length < wave) waves.push({ targets: [] })
          waves[wave - 1].targets.push({ id: row.id, resistance: row.resistance, reactionPassed: row.reaction === 'passed' })
        }
        if (waves.some((wave) => !wave.targets.length)) throw new Error(t('Le ondate devono essere consecutive, senza salti.'))
        return { ...base, kind: action, waves, dice: optionalDice(), crit }
      }
      case 'SplinteringStrike':
        if (!rows.length && !noHit) throw new Error(t('Scegli i bersagli colpiti oppure conferma che nessun bersaglio è stato colpito.'))
        return { ...base, kind: action, version: 'core-1.2', damagePool: noHit ? 0 : number(damagePool), dieSides: number(dieSides), allocations: noHit ? [] : rows.map((row) => ({ id: row.id, resistance: row.resistance, amount: number(row.amount), extraDie: number(row.extraDie) })) }
      case 'DeathRun':
        if (!rows.length && !noHit) throw new Error(t('Scegli i bersagli colpiti oppure conferma che nessun bersaglio è stato colpito.'))
        return { ...base, kind: action, targets: noHit ? [] : rows.map((row) => ({ id: row.id, resistance: row.resistance })), dice: noHit ? [] : diceOf(dice), removeIndices: noHit ? [] : rows.slice(1).map((row) => number(row.removeIndex)), bonus: number(bonus), dieSides: number(dieSides) }
      case 'SummonActivate': return { ...base, kind: action, summonKind: cardKey === 'bookOfExota' ? 'construct' : cardKey === 'midnightSpirit' ? 'midnightSpirit' : 'naturalFamiliar', ...(cardKey === 'naturalFamiliar' ? { flying } : {}), ...(zoneId ? { zoneId } : {}) }
      case 'SummonAttack': return { ...base, kind: action, summonId: summon?.id ?? '', target: { id: enemyId, resistance: rows.find((row) => row.id === enemyId)?.resistance ?? 'none' }, success: physicalSuccess(), dice: optionalDice(), crit }
      case 'SummonDissolve': case 'FamiliarSight': return { ...base, kind: action, summonId: summon?.id ?? '' }
      case 'FamiliarDamage': {
        const values = diceOf(dice)
        if (!rollInApp && values.length !== 1) throw new Error(t('Inserisci il risultato di un solo d6 del famiglio oppure scegli di tirarlo nell’app.'))
        return { ...base, kind: action, summonId: summon?.id ?? '', enemyId, die: rollInApp ? undefined : values[0], crit }
      }
      case 'MasteryArcanaSwap': return { ...base, kind: action, hopeDie: number(hopeDie), fearDie: number(fearDie) }
      case 'MasteryCodexBonus': case 'MasterySageNatural': return { ...base, kind: action }
      case 'MasteryCodexSwap': return { ...base, kind: action, replacementId }
      case 'MasteryGracePay': return { ...base, kind: action, stress: number(amount) }
      case 'MasteryGraceConvert': return { ...base, kind: action, targetId: enemyId, hp: number(amount) }
      case 'MasteryMidnightHope': return { ...base, kind: action, fearAlreadyGained: alreadyFear }
      case 'MasteryMidnightDamage': return { ...base, kind: action, fearDie: number(fearDie) }
      case 'MasterySageDouble': return { ...base, kind: action, trait }
      case 'MasterySplendor': return { ...base, kind: action, hp: number(amount), choice: choice === 'stress' ? 'stress' : 'hope' }
      case 'MasteryValorRepair': return { ...base, kind: action, hp: number(amount), armorSpent: 0 }
      default: throw new Error(t('Scegli un’azione disponibile per questa carta.'))
    }
  }
  const manualEvent = (): CoreCardEvent => action === 'ManualAction'
    ? { kind: 'action', ownerId: targetId, eventId: eventId.current }
    : action === 'ManualSigilDamage'
      ? { kind: 'damage', ownerId: targetId, targetId, enemyId: ongoing?.enemyId, amount: number(amount), eventId: eventId.current }
      : { kind: 'damage', ownerId: pcId, targetId: summon?.id, amount: number(amount), targeted: true, eventId: eventId.current }
  const diceHint = action === 'SigilSpend' ? t('{tokens}d8 del Sigillo', { tokens: ongoing?.tokens ?? 0 }) : action === 'ChainLightning' ? t('2d8 del danno magico') : action === 'FamiliarDamage' ? t('1d6 del famiglio') : summon?.kind === 'construct' ? t('2d10 del Costrutto (il +3 si aggiunge automaticamente)') : t('D6 dello Spirito: un dado per ogni punto del tratto da Incantatore')
  const title = t('Usa {n}', { n: card?.card.name ?? 'carta dominio' })
  const controls = <form className="stack" noValidate onChangeCapture={() => { setConfirmed(false); setProblem('') }} onSubmit={(event) => {
      event.preventDefault()
      if (reloading || tableProblem) return
      if (!confirmed) return setProblem(t('Conferma prima i presupposti della carta e l’evento da risolvere.'))
      try {
        let next: CoreCardActionResult
        if (action?.startsWith('Manual')) {
          if (!targetId && action !== 'ManualSummonHit') throw new Error(t('Scegli il personaggio coinvolto nell’evento del tavolo.'))
          if (action === 'ManualSigilDamage' && !(number(amount) > 0)) throw new Error(t('Inserisci il danno positivo che l’avversario segnato ha inflitto.'))
          const error = applyCoreCardEvent(expected, manualEvent())
          if (error) throw new Error(error)
          next = { note: t('Evento del tavolo registrato. Gettoni ed evocazioni aggiornati.') }
        } else {
          next = applyCoreCardAction(expected, buildRequest())
          if (next.problem || !next.pcs) throw new Error(next.problem ?? t('Azione della carta non applicata.'))
        }
        setResult(next); setProblem(''); setConfirmed(false); setExpected(rollCommandStamp()); eventId.current = uid('core-card-event')
      } catch (error) { setProblem(error instanceof Error ? error.message : t('Azione della carta non applicata.')); setRejectedTable(!!rollCommandProblem(expected)) }
    }}>
      <Field label={t('Azione della carta')}><select value={action ?? ''} onChange={(e) => { setAction(e.target.value as Action); setResult(null) }}>{available.map((kind) => <option key={kind} value={kind}>{ACTIONS[kind]}</option>)}</select></Field>
      {!available.length && <p role="alert">{t('Questa carta non ha comandi disponibili nella situazione corrente.')}</p>}
      {ongoing && <p className="callout">{t('{ONGOING_NAMES} attivo', { ONGOING_NAMES: ONGOING_NAMES[ongoing.kind] })}{['flight', 'invisibility'].includes(ongoing.kind) ? t(' · {tokens} gettoni', { tokens: ongoing.tokens }) : ongoing.kind === 'sigil' ? t(' · {tokens} dadi accumulati', { tokens: ongoing.tokens }) : ongoing.kind === 'zone' ? t(' · dado di protezione {tokens}', { tokens: ongoing.tokens }) : ''}.</p>}
      {summon && <p className="callout">{t('{SUMMON_NAMES} presente', { SUMMON_NAMES: SUMMON_NAMES[summon.kind] })}{summon.flying ? t(' · volante') : ''}.</p>}
      {['HealingHands', 'Counterspell', 'FlightActivate', 'InvisibilityActivate', 'ZoneActivate', 'SummonAttack'].includes(action) && <Field label={t('Esito del tiro risolto al tavolo')}><select value={success} onChange={(e) => setSuccess(e.target.value)}><option value="">{t('Indica l’esito')}</option><option value="success">{t('Successo')}</option><option value="failure">{t('Fallimento')}</option></select></Field>}
      {['HealingHands', 'InvisibilityActivate', 'ZoneReduce', 'ManualAction', 'ManualSigilDamage'].includes(action) && pcSelect(action === 'ManualSigilDamage' ? t('PG o alleato che ha subito il danno') : t('Personaggio destinatario'), targetId, setTarget, action === 'HealingHands' ? living.filter((p) => p.id !== pcId) : ['ZoneReduce', 'ManualAction'].includes(action) ? linked : living)}
      {['SigilActivate', 'FamiliarDamage', 'SummonAttack', 'MasteryGraceConvert'].includes(action) && enemySelect}
      {['ZoneActivate', 'ZoneOccupants', 'UnionActivate', 'ClarityActivate'].includes(action) && <fieldset className="stack tight"><legend>{t('Personaggi coinvolti')}</legend>{living.map((p) => <label key={p.id}><input type="checkbox" checked={targetIds.includes(p.id)} onChange={() => setTargets(targetIds.includes(p.id) ? targetIds.filter((id) => id !== p.id) : [...targetIds, p.id])} />{p.name}</label>)}<small>{t('Portata, posizione e consenso sono confermati dal GM. Lucidità richiede due creature; Unione almeno due.')}</small></fieldset>}
      {action === 'HealingHands' && <Field label={t('Cosa recuperare')}><select value={choice} onChange={(e) => setChoice(e.target.value)}><option value="hp">{t('Punti Ferita')}</option><option value="stress">{t('Stress')}</option></select></Field>}
      {action === 'LinkTransfer' && <>{pcSelect(t('Destinatario originale'), fromId, setFrom, linked)}{pcSelect(t('Destinatario che accetta i segni'), toId, setTo, linked)}<Field label={t('Segni da riassegnare')}><select value={track} onChange={(e) => setTrack(e.target.value as 'hp' | 'stress')}><option value="stress">{t('Stress')}</option>{ongoing?.kind === 'union' && <option value="hp">{t('Punti Ferita')}</option>}</select></Field>{numeric(t('Numero di segni ancora da applicare'), amount, setAmount, 1, 100)}<small>{t('I segni saranno applicati al nuovo destinatario. Devono essere ancora pendenti sul destinatario originale.')}</small></>}
      {action === 'ZoneReduce' && <>{numeric(t('Danno in arrivo prima delle soglie'), amount, setAmount, 1)}<small>{t('Registra la riduzione per il danno ancora da applicare al tavolo. Questo comando non segna PF.')}</small></>}
      {['SigilSpend', 'ChainLightning', 'SummonAttack', 'FamiliarDamage'].includes(action) && !noHit && <fieldset className="stack tight"><legend>{t('Dadi del danno')}</legend><small>{diceHint}</small><label><input type="checkbox" checked={rollInApp} onChange={(e) => setRollInApp(e.target.checked)} />{t('Tira questi dadi nell’app')}</label>{!rollInApp && <Field label={t('Risultati dei dadi del tavolo, separati da spazi')}><input value={dice} onChange={(e) => setDice(e.target.value)} /></Field>}<label><input type="checkbox" checked={crit} onChange={(e) => setCrit(e.target.checked)} />{t('Il colpo è un successo critico')}</label></fieldset>}
      {['ChainLightning', 'SplinteringStrike', 'DeathRun'].includes(action) && <fieldset className="stack"><legend>{t('Bersagli colpiti')}</legend>
        <label><input type="checkbox" checked={noHit} onChange={(e) => setNoHit(e.target.checked)} />{t('Nessun bersaglio è stato colpito')}</label>
        {!noHit && <>{enemies.length === 0 && <p>{t('Nessun avversario attivo nello scontro corrente.')}</p>}{enemies.map((enemy) => <label key={enemy.id}><input type="checkbox" checked={rows.some((row) => row.id === enemy.id)} onChange={() => setRows(rows.some((row) => row.id === enemy.id) ? rows.filter((row) => row.id !== enemy.id) : [...rows, { id: enemy.id, resistance: 'none', wave: '1', reaction: '', amount: '', extraDie: '', removeIndex: '0' }])} />{enemy.label}</label>)}
        {action === 'ChainLightning' && <small>{t('Prima ondata: soltanto bersagli del Tiro Incantesimo riuscito. Le successive partono da chi ha subito danni; il GM conferma le distanze.')}</small>}
        {action === 'SplinteringStrike' && <>{numeric(t('Unica riserva di danno da distribuire'), damagePool, setDamagePool)}{numeric(t('Facce del dado aggiuntivo'), dieSides, setDieSides, 2, 100)}<small>{t('Distribuiti:')}{' '}{rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)} / {damagePool || '—'}{t('. Ogni bersaglio riceve anche un proprio dado aggiuntivo.')}</small></>}
        {action === 'DeathRun' && <><Field label={t('Dadi dell’arma del primo attacco, con Competenza aumentata di uno')}><input value={dice} onChange={(e) => setDice(e.target.value)} /></Field>{numeric(t('Facce dei dadi dell’arma'), dieSides, setDieSides, 2, 100)}{numeric(t('Bonus fisso al danno'), bonus, setBonus, -1000, 1000)}<small>{t('Ordina i bersagli lungo il percorso rettilineo. Scegli quale dado rimuovere prima di ogni bersaglio successivo.')}</small></>}
        {rows.map((row, index) => {
          const remaining = diceOf(dice)
          for (const previous of rows.slice(1, index)) remaining.splice(number(previous.removeIndex), 1)
          return <fieldset className="stack tight" key={row.id}><legend>{t('Bersaglio {n}', { n: index + 1 })} · {enemies.find((enemy) => enemy.id === row.id)?.label ?? t('Non più disponibile')}</legend>
            <Field label={t('Resistenza del bersaglio {n}', { n: index + 1 })}><select value={row.resistance} onChange={(e) => rowPatch(row.id, { resistance: e.target.value as Resistance })}><option value="none">{t('Nessuna')}</option><option value="resistant">{t('Resistente')}</option><option value="immune">{t('Immune')}</option></select></Field>
            {action === 'ChainLightning' && <>{numeric(t('Ondata del bersaglio {index}', { index: index + 1 }), row.wave, (value) => rowPatch(row.id, { wave: value }), 1, 50)}<Field label={t('Reazione del bersaglio {n}', { n: index + 1 })}><select value={row.reaction} onChange={(e) => rowPatch(row.id, { reaction: e.target.value as DamageRow['reaction'] })}><option value="">{t('Indica la reazione')}</option><option value="passed">{t('Riuscita: nessun danno')}</option><option value="failed">{t('Fallita')}</option></select></Field></>}
            {action === 'SplinteringStrike' && <>{numeric(t('Danno assegnato al bersaglio {index}', { index: index + 1 }), row.amount, (value) => rowPatch(row.id, { amount: value }))}{numeric(t('Dado aggiuntivo del bersaglio {index}', { index: index + 1 }), row.extraDie, (value) => rowPatch(row.id, { extraDie: value }), 1, Number(dieSides) || 100)}</>}
            {action === 'DeathRun' && <>{index > 0 && <Field label={t('Dado da rimuovere prima del bersaglio {n}', { n: index + 1 })}><select value={row.removeIndex} onChange={(e) => rowPatch(row.id, { removeIndex: e.target.value })}>{remaining.map((value, i) => <option key={i} value={i}>{t('Dado {n}', { n: i + 1 })}: {value}</option>)}</select></Field>}<button className="small ghost" type="button" disabled={index === 0} onClick={() => { const next = [...rows]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; setRows(next); setConfirmed(false) }}>{t('Sposta prima')}</button></>}
          </fieldset>
        })}</>}
      </fieldset>}
      {action === 'SummonActivate' && <>{cardKey === 'naturalFamiliar' && <label><input type="checkbox" checked={flying} onChange={(e) => setFlying(e.target.checked)} />{t('Famiglio volante · una Speranza aggiuntiva')}</label>}{!!combat?.stage?.zones.length && <Field label={t('Posizione dell’evocazione')}><select value={zoneId} onChange={(e) => setZone(e.target.value)}><option value="">{t('Posizione concordata al tavolo')}</option>{combat.stage.zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select></Field>}</>}
      {action === 'SummonAttack' && <Field label={t('Resistenza dell’avversario')}><select value={rows.find((row) => row.id === enemyId)?.resistance ?? 'none'} onChange={(e) => setRows([{ id: enemyId, resistance: e.target.value as Resistance, wave: '1', reaction: '', amount: '', extraDie: '', removeIndex: '0' }])}><option value="none">{t('Nessuna')}</option><option value="resistant">{t('Resistente')}</option><option value="immune">{t('Immune')}</option></select></Field>}
      {action === 'MasteryArcanaSwap' && <>{numeric(t('Dado Speranza originale'), hopeDie, setHopeDie, 1, 20)}{numeric(t('Dado Paura originale'), fearDie, setFearDie, 1, 20)}<small>{t('Per un tiro già registrato nell’app usa lo scambio nel pannello dadi. Qui si registrano i risultati del tavolo.')}</small></>}
      {action === 'MasteryCodexSwap' && <Field label={t('Carta da prendere dalla riserva')}><select value={replacementId} onChange={(e) => setReplacement(e.target.value)}><option value="">{t('Scegli una carta della riserva')}</option>{pc?.domainCards.filter((entry) => !entry.inLoadout && !entry.permanentVault).map((entry) => <option key={entry.id} value={entry.id}>{entry.card.name}</option>)}</select></Field>}
      {action === 'MasteryGracePay' && <>{numeric(t('Costo Stress ancora da pagare'), amount, setAmount, 1, 100)}<small>{t('Si segneranno altrettante Caselle Armatura. Non pagare anche lo Stress del costo originale.')}</small></>}
      {action === 'MasteryGraceConvert' && numeric(t('PF ancora da infliggere all’avversario'), amount, setAmount, 1, 100)}
      {action === 'MasteryMidnightHope' && <label><input type="checkbox" checked={alreadyFear} onChange={(e) => setAlreadyFear(e.target.checked)} />{t('La Paura del GM è già stata aggiunta: rimuovila. Altrimenti deve essere ancora da ottenere.')}</label>}
      {action === 'MasteryMidnightDamage' && numeric(t('Dado Paura originale del colpo riuscito'), fearDie, setFearDie, 1, 20)}
      {action === 'MasterySageDouble' && <Field label={t('Tratto di questo tiro')}><select value={trait} onChange={(e) => setTrait(e.target.value as 'agility' | 'instinct')}><option value="agility">{t('Agilità')}</option><option value="instinct">{t('Istinto')}</option></select></Field>}
      {action === 'MasterySageNatural' && <p>{t('Il GM conferma che il Tiro Incantesimo avviene in un ambiente naturale.')}</p>}
      {action === 'MasterySplendor' && <>{numeric(t('PF ancora da segnare da sostituire'), amount, setAmount, 1, 100)}<Field label={t('Risorsa da pagare al posto dei PF')}><select value={choice === 'stress' ? 'stress' : 'hope'} onChange={(e) => setChoice(e.target.value)}><option value="hope">{t('Speranza')}</option><option value="stress">{t('Stress')}</option></select></Field></>}
      {action === 'MasteryValorRepair' && <>{numeric(t('PF subiti senza usare Armatura'), amount, setAmount, 1, 100)}<p>{t('Conferma di non aver segnato Caselle Armatura per questo danno. I PF devono essere già stati segnati.')}</p></>}
      {action?.startsWith('Manual') && <><p>{t('Usa questo comando soltanto per un evento risolto al tavolo e non registrato nell’app. Gli eventi dell’app aggiornano già questi effetti.')}</p>{action !== 'ManualAction' && numeric(action === 'ManualSigilDamage' ? t('Danno che l’avversario segnato ha inflitto') : t('Danno subito dall’evocazione (zero se solo bersagliata)'), amount, setAmount, action === 'ManualSigilDamage' ? 1 : 0)}</>}
      <label><input ref={confirmationRef} type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo portate, consenso dove richiesto, esito e presupposti della carta. L’evento non è già stato registrato.')}</label>
      {(tableProblem || problem) && <p role="alert">{tableProblem || problem}</p>}
      {tableProblem && <div className="stack tight"><p>{t('Ricarica i dati salvati, poi rivedi le scelte e conferma di nuovo. La cronologia Annulla locale viene svuotata; la carta non viene applicata.')}</p><button type="button" disabled={reloading} onClick={async () => {
        setReloading(true); setConfirmed(false); setReviewed(false)
        try {
          await useStore.persist.rehydrate()
          // Le vecchie istantanee non devono ripristinare il tavolo precedente alla ricarica.
          useUndo.setState({ steps: [] })
          if (useStore.getState().activeCampaignId !== campaignId.current) { onClose(); return }
          const next = rollCommandStamp(), error = rollCommandProblem(next)
          if (error) { setProblem(error); return }
          setExpected(next); setRejectedTable(false); setProblem(''); setResult(null); setReviewed(true)
          confirmationRef.current?.focus()
        } catch { setProblem(t('Impossibile ricaricare il tavolo. Nessun costo applicato.')) }
        finally { setReloading(false) }
      }}>{reloading ? t('Ricaricamento…') : t('Ricarica il tavolo e rivedi')}</button></div>}
      {reviewed && !tableProblem && <p role="status">{t('Tavolo ricaricato. Rivedi destinatari, esito e presupposti prima di confermare.')}</p>}
      {result && <section className="stack tight" aria-label={t('Ultimo risultato della carta')}><p role="status">{result.note}</p><Reaction reaction={result.reaction} /></section>}
      <div className="row between"><button type="button" onClick={onClose}>{t('Chiudi')}</button><button className="primary" type="submit" disabled={reloading || !!tableProblem || !confirmed || !action}>{t('Conferma azione della carta')}</button></div>
    </form>
  return inline ? <section className="stack" aria-label={title}><h3>{title}</h3>{controls}</section> : <Modal title={title} onClose={onClose} wide>{controls}</Modal>
}

export function CoreCardActionPanel({ pcId, cardId, inline = false }: { pcId: string; cardId: string; inline?: boolean }) {
  const pc = useStore((s) => s.pcs.find((entry) => entry.id === pcId)), [open, setOpen] = useState(false)
  const card = pc?.domainCards.find((entry) => entry.id === cardId)
  const key = card && (Object.keys(CARD_ACTIONS) as CoreCardKey[]).find((candidate) => isCoreCard(card.card, candidate))
  if (!pc || !card || card.permanentVault || !key) return null
  const state = sanitizeCoreCardState(pc.coreCards, pcId)
  if (!card.inLoadout && ![...state.ongoing, ...state.summons].some((entry) => entry.cardId === cardId)) return null
  return <div className="stack tight"><button className="small" type="button" aria-expanded={open} onClick={() => setOpen(true)}>{t('Usa carta…')}</button>{open && <CoreCardDialog key={`${pcId}:${cardId}`} pcId={pcId} cardId={cardId} cardKey={key} inline={inline} onClose={() => setOpen(false)} />}</div>
}
