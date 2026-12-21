import { lazy, Suspense, useState } from 'react'
import { oasisSource } from '../rules/hfHeritage.ts'
import { OUTCOME_LABEL, type RollOutcome } from '../rules/constants.ts'
import { NO_NPCS, restoreNpc } from '../rules/npcs.ts'
import { extendedFear, MAX_SHORT_RESTS, projectTicks, REST_LOG, shortRestsSinceLong, type RestKind } from '../rules/rest.ts'
import { tickCountdown } from '../rules/countdown.ts'
import { rollDie } from '../rules/dice.ts'
import { refreshesOn } from '../rules/equipment.ts'
import { clearMarks, doomActive, ENDURANCE_START, hfOf, longRestFear, restExpansion } from '../rules/hopeFear.ts'
import { useStore } from '../store/useStore.ts'
import type { PC } from '../types.ts'
import { TableCard } from './campaign/TableCard.tsx'
import { Modal } from './common.tsx'
import { notifyUndoable } from './ui/undoActions.ts'
import { companionRest, isBeastbound } from '../rules/companion.ts'
import { usePcsInPlay } from './usePcsInPlay.ts'
import { applyPcEvent } from '../rules/effects.ts'
import { martialTrainer } from '../rules/coreTactics.ts'
import { reconcileElementAuras } from '../rules/corePowers.ts'
import { applyDowntimeMoves, downtimeSlots, targetsAlly, type DowntimeMove, type ExtraDowntime, type MoveKey, type RestType } from '../rules/downtime.ts'
import { consumeFeast, feastRestPreflight, type MealAllocation } from '../rules/feast.ts'
import { restEndurance } from '../rules/restEndurance.ts'
import { travelProblem, travelStamp } from '../store/journeyActions.ts'
import { hasClass } from '../rules/classAccess.ts'
import { patronTribute } from '../rules/patronRecovery.ts'
import { reanimatedRestProblem } from '../rules/reanimatedRest.ts'
import { activeCoreCard } from '../rules/coreCardRules.ts'
import { advanceCalendarForEvent } from '../rules/campaignTime.ts'
import { rollCommandProblem, rollCommandStamp } from '../store/rollCommandGuard.ts'
import { usePrintedCards } from '../storage/printedCards.ts'
import { currentAncestryKey } from '../rules/heritage.ts'
import { changeShapeshifter } from '../rules/shapeshifter.ts'
import ShapeshifterRestFields, { type ShapeshifterRestDraft } from './pc/ShapeshifterRestFields.tsx'
import { umbraRestAvailable, type UmbraOutcome } from '../rules/umbraRest.ts'
import { UmbraRestResolution } from './campaign/UmbraRestResolution.tsx'
import { hopeMax } from '../store/core.ts'
import { prepareHuntRest, settleHuntRest } from '../rules/campaignRest.ts'
import { withRestUndo } from '../store/undo.ts'
import { lycanthropyOf } from '../rules/lycanthropy.ts'
import { journeyEncountersAvailable } from '../rules/journeyEncounters.ts'
import { coreCardEvent } from '../rules/coreCardActions.ts'
import { applyHfArmor, hfArmorProperty } from '../rules/hfEquipment.ts'
import { outcomeLabel, traitLabel } from '../i18n/labels.ts'
import { sameText } from '../i18n/i18n.ts'
import { ACCUMULATION_TRACKER } from '../rules/colossus.ts'

const ShapeshifterSetupDialog = lazy(() => import('./pc/ShapeshifterSetupDialog.tsx'))

/** Mossa del Warlock di Hope & Fear, disponibile in entrambi i riposi */
const TRIBUTE = { key: 'tribute' as MoveKey, label: 'Tributo al patrono (+Favore)' }

function movesFor(pc: PC, type: RestType, training: boolean, umbra = false, motherboard = false) {
  const options = hasClass(pc, 'warlock') ? [...MOVES[type].slice(0, -1), TRIBUTE, ...MOVES[type].slice(-1)] : MOVES[type]
  const trained = training ? [...options, { key: 'martialTraining' as const, label: 'Addestramento Marziale (+1 d6 Sterminatore)' }] : options
  const shaped = hfOf(pc).transformation === 'shapeshifter' ? [...trained, { key: 'shapeshift' as const, label: 'Cambiare Forma / Solo una Maschera' }] : trained
  const watched = umbra ? [...shaped, { key: 'watch' as const, label: 'Veglia (Dado Speranza contro l’Oscurità)' }] : shaped
  return motherboard ? [...watched, { key: 'craft' as const, label: 'Creare un potenziamento Ikonis' }] : watched
}

const MOVES: Record<RestType, { key: MoveKey; label: string }[]> = {
  short: [
    { key: 'wounds', label: 'Curare ferite (1d4+rango PF)' },
    { key: 'stress', label: 'Rimuovere Stress (1d4+rango)' },
    { key: 'armor', label: 'Riparare armature (1d4+rango caselle)' },
    { key: 'prepare', label: 'Prepararsi (+1 Speranza)' },
    { key: 'prepareTogether', label: 'Prepararsi insieme (+2 Speranza)' },
    { key: 'none', label: '— altro / nessuna —' },
  ],
  long: [
    { key: 'wounds', label: 'Curare tutte le ferite' },
    { key: 'stress', label: 'Liberare tutto lo Stress' },
    { key: 'armor', label: 'Riparare tutta l\'armatura' },
    { key: 'prepare', label: 'Prepararsi (+1 Speranza)' },
    { key: 'prepareTogether', label: 'Prepararsi insieme (+2 Speranza)' },
    { key: 'project', label: 'Lavorare a un progetto' },
    { key: 'none', label: '— altro / nessuna —' },
  ],
}

/** Ranger Ferale: il compagno fuori scena torna; toglie lo Stress che il PG toglie con le mosse */
function companionAfterRest(pc: PC, stressCleared: number, notes: string[]): PC {
  const c = pc.companion
  if (!c || !isBeastbound(pc)) return pc
  const next = companionRest(c, stressCleared)
  const name = c.name || 'Il compagno'
  if (c.away) notes.push(`${name} torna da ${pc.name} con 1 Stress recuperato`)
  if (stressCleared && c.stressMarked) notes.push(`${name} toglie ${Math.min(stressCleared, c.stressMarked)} Stress insieme a ${pc.name}`)
  return { ...pc, companion: next }
}

interface ProjectChoice {
  countdownId: string
  outcome: RollOutcome | 'auto'
}

export function RestModal({ onClose, initialKind, initialCraft }: { onClose: () => void; initialKind?: RestKind; initialCraft?: { pcId: string; designId: string } }) {
  const [initialEnduranceStamp] = useState(() => travelStamp(useStore.getState()))
  const [campaignStamp, setCampaignStamp] = useState(rollCommandStamp)
  const [guardCampaignRest] = useState(() => !!useStore.getState().campaign.motherboard?.enabled || useStore.getState().campaign.colossus?.phase === 'hunt' || journeyEncountersAvailable(useStore.getState().campaign))
  const pcs = usePcsInPlay()
  const campaign = useStore((s) => s.campaign)
  const journey = journeyEncountersAvailable(campaign)
  const [recordTime, setRecordTime] = useState(() => !!campaign.calendar)
  const [duration, setDuration] = useState('')
  const [timeEventId] = useState(() => `rest-time:${crypto.randomUUID()}`)
  const [sanctuary, setSanctuary] = useState(false)
  const [lattice, setLattice] = useState<Record<string, boolean>>({})
  const [huntTable, setHuntTable] = useState('')
  const [huntMontage, setHuntMontage] = useState<'' | 'short' | 'long' | 'none'>('')
  const { cards } = usePrintedCards()
  const feast = useStore((s) => s.campaign.feast)
  const umbra = useStore((s) => umbraRestAvailable(s.campaign))
  const [pyre, setPyre] = useState<'' | 'near' | 'away'>('')
  const [pendingUmbra, setPendingUmbra] = useState<{ pcs: PC[]; watchers: string[]; stamp: string; finish: (outcome: UmbraOutcome) => void } | null>(null)
  const [restaurant, setRestaurant] = useState(false)
  const [mealAllocation, setMealAllocation] = useState<MealAllocation>(() => feast?.enabled && feast.meal?.phase === 'served' ? Object.fromEntries(pcs.filter((p) => !p.dead).map((p) => [p.id, { hp: 0, stress: 0, hope: 0 }])) : {})
  const countdowns = useStore((s) => s.countdowns)
  const log = useStore((s) => s.log)
  const guaranteed = useStore((s) => !!s.settings.guaranteedProjects)
  const restTables = useStore((s) => s.campaign.tables).filter((t) => t.afterRest && !(umbra && t.name.trim().toLocaleLowerCase() === 'oscurità in agguato'))
  const shortDone = shortRestsSinceLong(log)
  const [kind, setKind] = useState<RestKind>(shortDone >= MAX_SHORT_RESTS ? 'long' : initialKind ?? 'short')
  const [interrupted, setInterrupted] = useState(false)
  const [extendedTicks, setExtendedTicks] = useState(3)
  const [choices, setChoices] = useState<Record<string, DowntimeMove[]>>(() =>
    Object.fromEntries(pcs.map((p) => [p.id, [{ key: p.dead ? 'none' : initialCraft?.pcId === p.id ? 'craft' : feast?.enabled ? feast.meal?.phase === 'served' && feast.meal.cooks.includes(p.id) ? 'feast' : 'none' : 'wounds', ...(initialCraft?.pcId === p.id ? { designId: initialCraft.designId } : {}) }, { key: p.dead ? 'none' : feast?.enabled ? 'armor' : 'stress' }]])),
  )
  const [extras, setExtras] = useState<Record<string, ExtraDowntime>>({})
  const [remains, setRemains] = useState<Record<string, boolean>>({})
  const [maskDrafts, setMaskDrafts] = useState<Record<string, ShapeshifterRestDraft>>({})
  const [maskSetupId, setMaskSetupId] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const [projects, setProjects] = useState<Record<string, ProjectChoice>>({})
  const [tickLongTerm, setTickLongTerm] = useState(true)
  const alliesWithDice = useStore((s) => s.campaign.npcs ?? NO_NPCS).filter((n) => n.ally && n.features.some((f) => f.dieMax !== null))
  const [restAllies, setRestAllies] = useState(true)
  const [report, setReport] = useState<string[] | null>(null)
  // un riposo lungo interrotto vale come breve; l'interludio esteso dà i benefici del lungo
  const type: RestType = kind === 'short' || (kind === 'long' && interrupted) ? 'short' : 'long'
  const noBenefit = kind === 'short' && interrupted
  const huntKind = kind === 'extended' ? huntMontage || 'none' : type
  const huntPreview = prepareHuntRest(campaign, huntKind)
  const chosenMoves = (pc: PC): DowntimeMove[] => Array.from({ length: downtimeSlots(pc) + (extras[pc.id]?.count ?? 0) + Number(!!activeCoreCard(pc, 'forager')) }, (_, i) => choices[pc.id]?.[i] ?? { key: 'none' })
  const setMove = (pc: PC, slot: number, next: DowntimeMove) => {
    const moves = chosenMoves(pc)
    moves[slot] = next
    setChoices({ ...choices, [pc.id]: moves })
    setProblem('')
  }
  const withMaskDraft = (pc: PC, move: DowntimeMove, slot: number): DowntimeMove => {
    const draft = maskDrafts[`${pc.id}:${slot}`]
    return move.key === 'shapeshift' && draft && (draft.feature === 0 || draft.feature === 1) ? { ...move, shapeshift: { ancestry: draft.ancestry, feature: draft.feature } } : move
  }
  function maskPcBefore(pc: PC, slot: number): PC {
    let current = pc
    for (let i = 0; i < slot; i++) {
      const move = withMaskDraft(pc, chosenMoves(pc)[i], i)
      if (move.key === 'shapeshift' && move.shapeshift) current = changeShapeshifter(current, move.shapeshift, cards).pc ?? current
    }
    return current
  }

  function apply() {
    const s = useStore.getState()
    const expected = rollCommandStamp()
    const changedRest = rollCommandProblem(campaignStamp)
    if (noBenefit && changedRest) return setProblem(changedRest)
    if (!noBenefit && type === 'long' && journeyEncountersAvailable(s.campaign) && !sanctuary) return setProblem('Il riposo lungo del Cammino richiede un santuario: conferma il luogo prima di applicare benefici o dadi.')
    if (guardCampaignRest || s.campaign.motherboard?.enabled || s.campaign.colossus?.phase === 'hunt' || journeyEncountersAvailable(s.campaign)) {
      const changed = rollCommandProblem(campaignStamp)
      if (changed) return setProblem(changed)
    }
    if (kind === 'extended' && s.campaign.colossus?.phase === 'hunt' && !huntMontage) return setProblem('Conferma quale riposo della caccia rappresenta il montaggio esteso, oppure gestisci separatamente i riposi.')
    const hunt = prepareHuntRest(s.campaign, huntKind, huntTable.trim() ? huntTable.trim().split(/[,;\s]+/).map(Number) : undefined)
    if (!hunt.plan) return setProblem(hunt.problem!)
    if (umbra) {
      const changed = rollCommandProblem(expected)
      if (changed) return setProblem(changed)
      if (!noBenefit && !pyre) return setProblem('Conferma se il gruppo riposa vicino a una Pira Sacra.')
    }
    if (pcs.some((p) => ['reanimated', 'shapeshifter'].includes(hfOf(p).transformation ?? ''))) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setProblem(changed)
    }
    const hasEndurance = s.campaign.trackers.some((t) => t.rule === 'endurance')
    if (hasEndurance) {
      const changed = travelProblem(initialEnduranceStamp)
      if (changed) return setProblem(changed)
    }
    const notes: string[] = []
    const time = recordTime && s.campaign.calendar ? advanceCalendarForEvent(s.campaign.calendar, { id: timeEventId, durationMinutes: Number(duration) * (journey || kind === 'extended' ? s.campaign.calendar.definition.minutesPerDay : 1), title: noBenefit ? 'Riposo interrotto' : kind === 'extended' ? 'Interludio esteso' : type === 'long' ? 'Riposo lungo' : 'Riposo breve', participants: pcs.map((p) => p.name).join(', '), notes: 'Durata confermata dal GM.' }) : undefined
    if (time?.problem || recordTime && s.campaign.calendar && !duration.trim()) return setProblem(time?.problem ?? 'Conferma la durata del riposo per aggiornare il calendario.')
    if (noBenefit) {
      withRestUndo(() => {
        const hunted = settleHuntRest(hunt.plan!)
        notes.push(...hunted.notes)
        if (hasEndurance) {
          const ended = restEndurance(s.pcs, hunted.trackers, pcs.map((p) => p.id), false)
          useStore.setState({ pcs: ended.pcs, campaign: { ...s.campaign, trackers: ended.trackers } })
        } else if (hunted.trackers !== s.campaign.trackers) useStore.setState({ campaign: { ...s.campaign, trackers: hunted.trackers } })
        if (time?.calendar) useStore.setState({ campaign: { ...useStore.getState().campaign, calendar: time.calendar } })
        s.addLog('rest', `${REST_LOG.interrupted}: nessun beneficio${notes.length ? `; ${notes.join('; ')}` : ''}`)
        setReport(['Riposo breve interrotto: nessun beneficio per i PG.', ...notes, ...(hasEndurance ? ['I conti di Resistenza dei partecipanti sono terminati all’inizio del riposo. Non ripartono da 6 finché un riposo non si conclude.'] : [])])
        notifyUndoable('Riposo interrotto registrato.')
      })
      return
    }
    const resting = new Set(pcs.map((p) => p.id))
    const selectedMoves = Object.fromEntries(pcs.map((p) => [p.id, chosenMoves(p).map((move, slot) => withMaskDraft(p, move, slot))]))
    for (const pc of pcs) {
      if (!selectedMoves[pc.id].some((move) => move.key === 'project' && (type === 'long' || move.recoverySourceId))) continue
      const project = s.countdowns.find((c) => c.id === projects[pc.id]?.countdownId)
      if (!project) return setProblem(`${pc.name}: scegli un conto disponibile per il progetto prima di applicare il riposo.`)
      if (project.paused) return setProblem(`${pc.name}: il progetto è in pausa. Riprendilo o scegli un'altra mossa, senza consumare il riposo.`)
    }
    const checked = s.campaign.feast ? feastRestPreflight(s.campaign.feast, s.pcs, [...resting], selectedMoves, restaurant) : { pcs: s.pcs }
    for (const pc of pcs) if (selectedMoves[pc.id].some((move) => move.targetId && !s.pcs.some((target) => target.id === move.targetId))) return setProblem(`${pc.name}: destinatario non disponibile nel gruppo che riposa.`)
    if (changedRest) return setProblem(changedRest)
    if (!checked.pcs) return setProblem(checked.problem!)
    if (s.campaign.feast?.enabled) {
      if (Object.keys(mealAllocation).some((id) => !resting.has(id))) return setProblem('Un commensale non appartiene al gruppo che riposa.')
      const checkMeal = consumeFeast(s.campaign.feast, checked.pcs, mealAllocation)
      if (checkMeal.problem) return setProblem(checkMeal.problem)
      const healed = checkMeal.pcs!.filter((p) => p.hpMarked < checked.pcs!.find((before) => before.id === p.id)!.hpMarked).map((p) => p.id)
      const problem = reanimatedRestProblem(checked.pcs, healed, remains)
      if (problem) return setProblem(problem)
    }
    const moved = applyDowntimeMoves(checked.pcs, [...resting], selectedMoves, type, extras, undefined, remains, cards, umbra, s.campaign.motherboard ? { state: s.campaign.motherboard, lattice } : undefined, s.countdowns, journeyEncountersAvailable(s.campaign))
    if (moved.problem) return setProblem(moved.problem)
    notes.push(...moved.notes)
    const updated = moved.pcs!.map((pc) => {
      // chi non gioca l'avventura attiva non riposa con il gruppo
      if (!resting.has(pc.id) || pc.dead) return pc
      const before = s.pcs.find((p) => p.id === pc.id)!
      const rested = applyPcEvent(companionAfterRest(restExpansion(pc, type, notes, remains[pc.id] === true), Math.max(0, before.stressMarked - pc.stressMarked), notes), type === 'long' ? 'longRest' : 'shortRest')
      // carte "una volta per riposo / per riposo lungo" di nuovo disponibili
      const refreshed = rested.domainCards.filter((d) => !d.usage && d.exhausted && refreshesOn(d.card.text, type))
      if (refreshed.length) notes.push(`${pc.name} recupera ${refreshed.map((d) => d.card.name).join(', ')}`)
      return {
        ...rested,
        spotlight: 0,
        domainCards: rested.domainCards.map((d) => (!d.usage && d.exhausted && refreshesOn(d.card.text, type) ? { ...d, exhausted: false } : d)),
      }
    })
    // carte core: usi per riposo, Unione e Lucidità, evocazioni che svaniscono al riposo
    let finalPcs = updated
    for (const pc of pcs) if (resting.has(pc.id) && !pc.dead) finalPcs = coreCardEvent(finalPcs, { kind: 'rest', ownerId: pc.id, eventId: `${timeEventId}:${pc.id}`, restType: type })
    // Rimarginante (armatura Hope & Fear): ogni riposo completato cancella una Casella Armatura
    for (const pc of pcs) {
      const current = finalPcs.find((p) => p.id === pc.id)
      if (!current || !resting.has(pc.id) || current.dead || hfArmorProperty(current.armor) !== 'mending' || current.armorMarked < 1) continue
      const mended = applyHfArmor(current, { kind: 'mending', completedRest: true, eventId: `${timeEventId}:mending:${pc.id}`, confirmed: true })
      if (mended.pc) { finalPcs = finalPcs.map((p) => p.id === pc.id ? mended.pc! : p); notes.push(mended.note!) }
    }
    let finalCampaign = moved.motherboard ? { ...s.campaign, motherboard: moved.motherboard } : s.campaign
    if (time?.calendar) finalCampaign = { ...finalCampaign, calendar: time.calendar }
    if (s.campaign.feast?.enabled) {
      const consumed = consumeFeast(s.campaign.feast, finalPcs, mealAllocation)
      if (consumed.problem) return setProblem(consumed.problem)
      finalPcs = consumed.pcs!.map((p) => { const before = updated.find((x) => x.id === p.id)!; return resting.has(p.id) ? companionAfterRest(p, Math.max(0, before.stressMarked - p.stressMarked), notes) : p })
      notes.push(...(consumed.notes ?? []))
      finalCampaign = { ...finalCampaign, feast: consumed.state }
    }
    const perform = (darkness?: UmbraOutcome) => withRestUndo(() => {
      {
        const changed = rollCommandProblem(expected)
        if (changed) return setProblem(changed)
      }
      const afterCurses = finalPcs.map((p) => moved.transformedIds?.includes(p.id) ? { ...p, hf: { ...p.hf, transformation: 'werewolf' as const, wolfForm: false } } : p)
      const settledPcs = darkness?.hope ? afterCurses.map((p) => resting.has(p.id) && !p.dead ? { ...p, hope: Math.min(hopeMax(p), p.hope + 1) } : p) : afterCurses
      const hunted = settleHuntRest(hunt.plan!)
      notes.push(...hunted.notes)
      if (hunted.trackers !== s.campaign.trackers) finalCampaign = { ...finalCampaign, trackers: hunted.trackers }
      useStore.setState({ pcs: reconcileElementAuras(settledPcs), ...(finalCampaign !== s.campaign ? { campaign: finalCampaign } : {}), ...(moved.countdowns ? { countdowns: moved.countdowns.filter((c) => !c.lycanthropyOwnerId || !moved.transformedIds?.includes(c.lycanthropyOwnerId)) } : {}) })
      // Hope & Fear: Segnato a Morte termina col riposo
      if (s.combat) useStore.setState({ combat: { ...s.combat, adversaries: clearMarks(s.combat.adversaries, ['markedForDeath']) } })

      // Hope & Fear, Tracciato della Rovina: con i Presagi oscuri il riposo lungo tira due volte
      const doubleFear = type === 'long' && kind === 'long' && doomActive(s.campaign.trackers, 'doom-1')
      const longFear = type === 'long' && kind === 'long' ? longRestFear(pcs.length, doubleFear) : null
      const extFear = kind === 'extended' ? extendedFear(pcs.length) : null
      const fearGain = extFear ? extFear.total : longFear ? longFear.total : rollDie(4)
      const fearReason = extFear
        ? `interludio esteso: 1d6 per PG (${extFear.rolls.join(', ')})`
        : type === 'short'
          ? 'riposo breve: 1d4'
          : doubleFear
            ? `riposo lungo: 1d4 due volte (${longFear!.rolls.join(', ')}) + n. PG`
            : 'riposo lungo: 1d4 + n. PG'
      s.changeFear(fearGain, fearReason)
      notes.push(`Il GM guadagna ${fearGain} Paura${doubleFear ? ' (Presagi oscuri: il più alto di due d4)' : ''}`)

      // mossa "Lavorare a un progetto": avanza il conto alla rovescia scelto
      for (const pc of pcs) {
        const moves = selectedMoves[pc.id] ?? []
        const count = moves.filter((m) => m.key === 'project').length
        const pj = projects[pc.id]
        if (!count || !pj?.countdownId) continue
        const cd = useStore.getState().countdowns.find((c) => c.id === pj.countdownId)
        if (!cd) continue
        const ticks = projectTicks(pj.outcome, guaranteed) * count
        const r = tickCountdown(cd, ticks)
        s.updateCountdown(cd.id, r.countdown)
        notes.push(`${pc.name}, progetto «${cd.name}»: −${ticks}${pj.outcome !== 'auto' ? ` (${outcomeLabel(pj.outcome)})` : ''} → ${r.countdown.current}${r.triggered ? ' — COMPLETATO' : ''}`)
      }

      // Resistenza in viaggio: a fine riposo ogni PG riparte da 6 e la Vulnerabilità del viaggio finisce
      if (hasEndurance) {
        const fresh = useStore.getState(), renewed = restEndurance(fresh.pcs, fresh.campaign.trackers, [...resting], true)
        useStore.setState({ pcs: renewed.pcs, campaign: { ...fresh.campaign, trackers: renewed.trackers } })
        notes.push(`Resistenza dei partecipanti: riparte da ${ENDURANCE_START}; valori degli assenti conservati`)
      }

      if (type === 'long' && restAllies && alliesWithDice.length > 0) {
        const ids = new Set(alliesWithDice.map((n) => n.id))
        s.setCampaign({ npcs: (useStore.getState().campaign.npcs ?? []).map((n) => (ids.has(n.id) ? restoreNpc(n) : n)) })
        notes.push(`${alliesWithDice.map((n) => n.name).join(', ')} recupera${alliesWithDice.length > 1 ? 'no' : ''} i dadi d’uso`)
      }

      if (tickLongTerm && type === 'long') {
        const ticks = kind === 'extended' ? extendedTicks : 1
        for (const cd of useStore.getState().countdowns.filter((c) => c.longTerm && !c.paused && !c.lycanthropyOwnerId && !c.name.startsWith('Licantropia di '))) {
          const r = tickCountdown(cd, ticks)
          s.updateCountdown(cd.id, r.countdown)
          notes.push(`${cd.name}: −${ticks} → ${r.countdown.current}${r.triggered ? ` — SCATTATO: ${cd.trigger}` : ''}${cd.beats[r.countdown.current] ? ` (${cd.beats[r.countdown.current]})` : ''}`)
        }
      }
      if (darkness) {
        if (darkness.fear) s.changeFear(darkness.fear, 'Oscurità in Agguato')
        notes.push(darkness.note)
      } else if (umbra && pyre === 'near') notes.push('Pira Sacra vicina: nessun tiro Oscurità in Agguato; la Paura ordinaria del riposo resta invariata')
      const title = kind === 'extended' ? REST_LOG.extended : type === 'short' ? `${REST_LOG.short}${kind === 'long' ? ' (riposo lungo interrotto)' : ''}` : REST_LOG.long
      s.addLog('rest', `${title}: ${notes.join('; ')}`)
      setReport(notes)
      setPendingUmbra(null)
      notifyUndoable('Riposo applicato.')
    })
    if (umbra && pyre === 'away') setPendingUmbra({ pcs: finalPcs.filter((p) => resting.has(p.id)), watchers: pcs.filter((p) => !p.dead && selectedMoves[p.id]?.some((m) => m.key === 'watch')).map((p) => p.id), stamp: expected, finish: perform })
    else perform()
  }

  return (
    <Modal title="Riposo" onClose={onClose} wide>
      {pendingUmbra ? <UmbraRestResolution pcs={pendingUmbra.pcs} watcherIds={pendingUmbra.watchers} check={() => rollCommandProblem(pendingUmbra.stamp)} onApply={pendingUmbra.finish} onCancel={onClose} /> : report ? (
        <>
          <ul>
            {report.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <small className="muted">Ricorda: gli effetti "fino al prossimo riposo" terminano; i giocatori possono scambiare le carte dominio tra dotazione e riserva.</small>
          {restTables.map((t) => (
            <TableCard key={t.id} table={t} />
          ))}
          <button onClick={onClose}>Chiudi</button>
        </>
      ) : (
        <>
          <div className="row">
            <button className={kind === 'short' ? 'active' : ''} onClick={() => setKind('short')} disabled={shortDone >= MAX_SHORT_RESTS} title={shortDone >= MAX_SHORT_RESTS ? 'Tre riposi brevi già fatti: serve un riposo lungo' : undefined}>
              {journey ? 'Riposo breve (1 giorno)' : 'Riposo breve (~1 ora)'}
            </button>
            <button className={kind === 'long' ? 'active' : ''} onClick={() => setKind('long')}>
              {journey ? 'Riposo lungo (diversi giorni, santuario)' : 'Riposo lungo (alcune ore)'}
            </button>
            <button className={kind === 'extended' ? 'active' : ''} onClick={() => setKind('extended')} title="Giorni o settimane raccontati in montaggio (manuale p. 183)">
              Interludio esteso (giorni)
            </button>
          </div>
          {journey && type === 'long' && <label><input type="checkbox" checked={sanctuary} onChange={(e) => { setSanctuary(e.target.checked); setProblem('') }} />Confermo che il gruppo riposa in un santuario</label>}
          <small className={shortDone >= MAX_SHORT_RESTS ? 'tag warn' : 'muted'}>
            Riposi brevi dall'ultimo lungo: {shortDone}/{MAX_SHORT_RESTS}.{shortDone >= MAX_SHORT_RESTS ? ' Serve un riposo lungo.' : ''}
          </small>
          {kind !== 'extended' && (
            <label>
              <input type="checkbox" checked={interrupted} onChange={(e) => setInterrupted(e.target.checked)} /> Interrotto (per esempio da un attacco):{' '}
              {kind === 'short' ? 'nessun beneficio' : 'vale come un riposo breve, anche dopo tre brevi'}
            </label>
          )}
          {kind === 'extended' && (
            <div className="callout stack tight">
              <span>
                Raccontate il passare del tempo in montaggio: cosa vuole ottenere ogni PG? Alcuni obiettivi si risolvono senza tiri, altri con un tiro o un progetto. I PG recuperano come dopo un riposo lungo.
              </span>
              <label className="row tight">
                Tacche dei conti alla rovescia a lungo termine:
                <input type="number" min={0} max={12} value={extendedTicks} style={{ width: '4rem' }} onChange={(e) => setExtendedTicks(Math.max(0, parseInt(e.target.value, 10) || 0))} />
              </label>
            </div>
          )}
          {campaign.calendar && <section className="callout stack"><label><input type="checkbox" checked={recordTime} onChange={(e) => setRecordTime(e.target.checked)} />Registra durata e attività nel calendario</label>{recordTime && <label>Durata confermata dal GM ({journey || kind === 'extended' ? 'giorni del mondo' : 'minuti'})<input type="number" min={0} step={1} aria-label="Durata del riposo" value={duration} onChange={(e) => setDuration(e.target.value)} /></label>}</section>}
          {pcs.length === 0 && <p className="muted">Nessun PG nel gruppo.</p>}
          {feast?.enabled && <section className="callout stack"><b>Banchetto · recuperi della campagna</b><p>PF, Stress e Speranza si recuperano col pasto; le altre mosse restano disponibili. Ogni cuoco deve scegliere Preparare un Banchetto.</p><label><input type="checkbox" checked={restaurant} onChange={(e) => setRestaurant(e.target.checked)} />Ristorante Da Berry aperto nelle vicinanze: 1 manciata per ogni mossa di recupero, massimo 2 per PG</label>
            {feast.meal?.phase === 'served' && <><b>{feast.meal.name} · valore {feast.meal.value} per ciascun commensale</b>{pcs.filter((p) => !p.dead).map((p) => <div className="row" key={p.id}><label><input type="checkbox" checked={!!mealAllocation[p.id]} onChange={(e) => { const next = { ...mealAllocation }; if (e.target.checked) next[p.id] = { hp: 0, stress: 0, hope: 0 }; else delete next[p.id]; setMealAllocation(next) }} />{p.name} consuma</label>{mealAllocation[p.id] && (['hp', 'stress', 'hope'] as const).map((k) => <label key={k}>{k === 'hp' ? 'PF' : k === 'stress' ? 'Stress' : 'Speranza'}<input type="number" min={0} max={feast.meal!.value} aria-label={`Pasto ${k} di ${p.name}`} value={mealAllocation[p.id][k]} onChange={(e) => setMealAllocation({ ...mealAllocation, [p.id]: { ...mealAllocation[p.id], [k]: Number(e.target.value) } })} /></label>)}</div>)}</>}
          </section>}
          {pcs.map((pc) => <section className="callout stack" key={pc.id} aria-label={`Mosse di ${pc.name}`}>
            <div className="row between"><b>{pc.name}</b><small>{chosenMoves(pc).length} mosse{downtimeSlots(pc) > 2 ? ' · bonus da privilegi attivi' : ''}{pc.dead ? ' · oltre il velo' : ''}</small></div>
            {!pc.dead && hfOf(pc).transformation === 'reanimated' && pc.hpMarked > 0 && <div className="stack tight"><small>Cadavere: per recuperare PF durante questo riposo servono resti recenti, anche con cure alleate o un pasto. Senza conferma, Artica conserva gli altri benefici ma non cura PF.</small><label><input type="checkbox" disabled={noBenefit} checked={remains[pc.id] === true} onChange={(e) => { setRemains({ ...remains, [pc.id]: e.target.checked }); setProblem('') }} />Confermo resti recenti disponibili per {pc.name} e ne descrivo l’uso al tavolo</label></div>}
            {pc.effects?.filter((e) => e.restMoves).map((e) => <small className="muted" key={e.id}>{e.source}: +{e.restMoves}</small>)}
            <div className="downtime-moves">{chosenMoves(pc).map((move, slot) => <div className="stack tight" key={slot}>
              <label className="field"><span>{slot === 0 ? 'Prima mossa' : slot === 1 ? 'Seconda mossa' : `Mossa ${slot + 1}`}</span><select disabled={noBenefit || pc.dead} aria-label={`${slot === 0 ? 'Prima mossa' : slot === 1 ? 'Seconda mossa' : `Mossa ${slot + 1}`} di ${pc.name}`} value={move.key} onChange={(e) => { setMove(pc, slot, { key: e.target.value as MoveKey, recoverySourceId: move.recoverySourceId, ...(e.target.value === 'forage' ? { forage: { choice: 1 } } : {}) }); const next = { ...maskDrafts }; delete next[`${pc.id}:${slot}`]; setMaskDrafts(next) }}>
                {movesFor(pc, move.recoverySourceId ? 'long' : type, pcs.some(martialTrainer), umbra, !!campaign.motherboard?.enabled).filter((m) => (slot < downtimeSlots(pc) + (extras[pc.id]?.count ?? 0) || m.key === 'none') && (!feast?.enabled || restaurant || !['wounds', 'stress', 'prepare', 'prepareTogether'].includes(m.key))).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                {activeCoreCard(pc, 'forager') && <option value="forage">Foraggiare (mossa aggiuntiva, massimo cinque scorte)</option>}
                {feast?.enabled && <option value="feast">Preparare un Banchetto (piatto pronto richiesto)</option>}
                {lycanthropyOf(pc, countdowns)?.current ? <option value="lycanthropy">Contrastare la licantropia (una mossa)</option> : null}
                {journey && <option value="locateEcho" disabled={pc.unconscious}>Individuare gli Echi (una mossa, nessun tiro)</option>}
                {hfOf(pc).transformation === 'reanimated' && (pc.reanimatedLoadoutMax ?? 5) < 5 && <option value="reanimatedLoadout" disabled={chosenMoves(pc).filter((m, index) => index !== slot && m.key === 'reanimatedLoadout').length >= 5 - (pc.reanimatedLoadoutMax ?? 5)}>Recuperare dotazione del Rianimato (+1 capacità, una mossa)</option>}
              </select></label>
              {type === 'short' && move.key !== 'forage' && pcs.some((p) => activeCoreCard(p, 'recovery')) && <label>Recupero: usa una mossa lunga<select aria-label={`Recupero mossa ${slot + 1} di ${pc.name}`} value={move.recoverySourceId ?? ''} onChange={(e) => setMove(pc, slot, { ...move, recoverySourceId: e.target.value || undefined })}><option value="">Non usare</option>{pcs.filter((p) => activeCoreCard(p, 'recovery') && !p.dead && !p.unconscious).map((p) => <option key={p.id} value={p.id}>{p.name}{p.id !== pc.id ? ' (1 Speranza)' : ''}</option>)}</select></label>}
              {move.key === 'forage' && <><label>d6 Foraggiare (vuoto = app)<input type="number" min={1} max={6} aria-label={`d6 Foraggiare di ${pc.name}`} value={move.forage?.value ?? ''} onChange={(e) => setMove(pc, slot, { ...move, forage: { choice: move.forage?.choice ?? 1, value: e.target.value ? Number(e.target.value) : undefined } })} /></label><label>Con 6, scegli<select value={move.forage?.choice ?? 1} onChange={(e) => setMove(pc, slot, { ...move, forage: { ...move.forage, choice: Number(e.target.value) } })}>{['Cibo unico', 'Bella reliquia', 'Runa arcana', 'Fiala curativa', 'Portafortuna'].map((name, i) => <option key={name} value={i + 1}>{name}</option>)}</select></label></>}
              {targetsAlly(move.key) && <label className="field"><span>Destinatario</span><select disabled={noBenefit || pc.dead} aria-label={`Destinatario mossa ${slot + 1} di ${pc.name}`} value={move.targetId ?? pc.id} onChange={(e) => setMove(pc, slot, { ...move, targetId: e.target.value })}>{pcs.filter((p) => !p.dead).map((p) => <option key={p.id} value={p.id}>{p.id === pc.id ? `${p.name} (sé)` : p.name}</option>)}</select></label>}
              {type === 'short' && !move.recoverySourceId && ['wounds', 'stress', 'armor'].includes(move.key) && <label className="field"><span>d4 del tavolo (vuoto = tira nell’app)</span><input type="number" min={1} max={4} disabled={noBenefit || pc.dead} aria-label={`Dado mossa ${slot + 1} di ${pc.name}`} value={move.tableValue ?? ''} onChange={(e) => setMove(pc, slot, { ...move, tableValue: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>}
              {type === 'short' && !move.recoverySourceId && ['wounds', 'stress', 'armor'].includes(move.key) && pcs.some(oasisSource) && <div className="row tight"><label className="field"><span>Oasi · ripeti il d4 e tieni il più alto</span><select disabled={noBenefit || pc.dead} aria-label={`Oasi mossa ${slot + 1} di ${pc.name}`} value={move.oasis?.sourceId ?? ''} onChange={(e) => setMove(pc, slot, { ...move, oasis: e.target.value ? { sourceId: e.target.value } : undefined })}><option value="">Non usare</option>{pcs.filter(oasisSource).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                {move.oasis && <label className="field"><span>Secondo d4 al tavolo (vuoto = app)</span><input type="number" min={1} max={4} aria-label={`Secondo d4 Oasi mossa ${slot + 1} di ${pc.name}`} value={move.oasis.value ?? ''} onChange={(e) => setMove(pc, slot, { ...move, oasis: { ...move.oasis!, value: e.target.value === '' ? undefined : Number(e.target.value) } })} /></label>}</div>}
              {move.key === 'tribute' && <small>Tributo: +{patronTribute(pc).gain} Favore, usando {patronTribute(pc).trait ? traitLabel(patronTribute(pc).trait!) : 'il tratto da incantatore registrato'}. Nessun dado richiesto.</small>}
              {move.key === 'craft' && <label className="field"><span>Progetto Ikonis</span><select disabled={noBenefit || pc.dead} aria-label={`Progetto Ikonis mossa ${slot + 1} di ${pc.name}`} value={move.designId ?? ''} onChange={(e) => setMove(pc, slot, { ...move, designId: e.target.value })}><option value="">Scegli il progetto</option>{campaign.motherboard?.designs.map((d) => <option key={d.id} value={d.id}>{d.name} · rango {d.tier}</option>)}</select></label>}
              {move.key === 'shapeshift' && <ShapeshifterRestFields pc={maskPcBefore(pc, slot)} slot={slot} cards={cards} value={maskDrafts[`${pc.id}:${slot}`] ?? { ancestry: currentAncestryKey(maskPcBefore(pc, slot)) }} disabled={noBenefit || pc.dead} onChange={(draft) => { setMaskDrafts({ ...maskDrafts, [`${pc.id}:${slot}`]: draft }); setProblem('') }} onSetup={() => setMaskSetupId(pc.id)} />}
              {move.key === 'locateEcho' && <div className="stack tight"><label>Direzione del santuario con Eco più vicino<select aria-label={`Direzione Eco mossa ${slot + 1} di ${pc.name}`} value={move.echo?.direction ?? ''} onChange={(e) => setMove(pc, slot, { ...move, echo: { direction: e.target.value as NonNullable<DowntimeMove['echo']>['direction'], closestConfirmed: false } })}><option value="">Conferma con il GM</option>{['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'].map((direction) => <option key={direction} value={direction}>{direction}</option>)}</select></label><label><input type="checkbox" disabled={!move.echo?.direction} checked={move.echo?.closestConfirmed === true} onChange={(e) => { if (move.echo) setMove(pc, slot, { ...move, echo: { ...move.echo, closestConfirmed: e.target.checked } }) }} />Il GM conferma che questa direzione conduce al santuario più vicino con un’Eco ancora presente.</label><small>I Cercatori vicini possono apprendere la direzione generale del Ricettacolo; decide il GM. Questa mossa non tira dadi né spende altre risorse.</small></div>}
            </div>)}</div>
            {campaign.motherboard?.enabled && !pc.dead && <label><input type="checkbox" disabled={noBenefit} checked={lattice[pc.id] === true} onChange={(e) => { setLattice({ ...lattice, [pc.id]: e.target.checked }); setProblem('') }} />Confermo accesso al Reticolo per {pc.name} tramite briglia o altri mezzi</label>}
            {!pc.dead && <details><summary>Deroga GM: mosse aggiuntive</summary><div className="fields"><label className="field">Quantità<input type="number" min={0} max={4} aria-label={`Mosse aggiuntive GM per ${pc.name}`} value={extras[pc.id]?.count ?? 0} onChange={(e) => setExtras({ ...extras, [pc.id]: { count: Math.max(0, Math.min(4, Math.trunc(Number(e.target.value) || 0))), source: extras[pc.id]?.source ?? '' } })} /></label>{!!extras[pc.id]?.count && <label className="field">Fonte della deroga<input aria-label={`Fonte mosse aggiuntive per ${pc.name}`} value={extras[pc.id]?.source ?? ''} onChange={(e) => setExtras({ ...extras, [pc.id]: { ...extras[pc.id], source: e.target.value } })} placeholder="Privilegio o regola della campagna" /></label>}</div></details>}
          </section>)}
          {noBenefit && <p className="muted">Nessuna mossa di interludio: il riposo è stato interrotto.</p>}
          {campaign.colossus?.phase === 'hunt' && <fieldset className="stack tight"><legend>Caccia · Il Risveglio di Kudamat</legend><small>Questo riposo registra l’Accumulo insieme agli altri effetti, anche se interrotto: breve +1, lungo +2. Non segnarlo di nuovo negli Strumenti.</small>{kind === 'extended' && <label className="field">Riposi nel montaggio<select value={huntMontage} onChange={(e) => setHuntMontage(e.target.value as typeof huntMontage)}><option value="">Conferma con il GM</option><option value="short">Un riposo breve (+1)</option><option value="long">Un riposo lungo (+2)</option><option value="none">Riposi distinti gestiti separatamente</option></select></label>}{huntPreview.plan?.dice ? <label className="field">d12 di Kudamat al tavolo (vuoto = app)<input value={huntTable} onChange={(e) => setHuntTable(e.target.value)} placeholder={`${huntPreview.plan.dice} risultati da 1 a 12`} /></label> : <small>{huntPreview.problem ?? `Indicatore dopo il riposo: ${huntPreview.plan?.trackers.find((t) => sameText(t.name, ACCUMULATION_TRACKER))?.value ?? '—'}`}</small>}</fieldset>}
          {umbra && !noBenefit && <fieldset className="stack tight"><legend>L’Era di Umbra · luogo del riposo</legend><label className="field">Pira Sacra<select value={pyre} onChange={(e) => { setPyre(e.target.value as typeof pyre); setProblem('') }}><option value="">Conferma il luogo</option><option value="near">Il gruppo è vicino a una Pira Sacra</option><option value="away">Il gruppo è lontano da una Pira Sacra</option></select></label><small>Vicino alla Pira non si tira Oscurità in Agguato. Lontano, prepara il riposo e poi risolvi il d12 e le eventuali Veglie prima di applicare tutto. Veglia occupa una delle mosse del PG; non sostituisce la Paura ordinaria del riposo.</small>{kind === 'extended' && <small>L’interludio esteso risolve qui un solo tiro finale; concorda al tavolo eventuali riposi distinti nel montaggio.</small>}</fieldset>}
          {type === 'long' &&
            pcs
              .filter((pc) => chosenMoves(pc).some((m) => m.key === 'project'))
              .map((pc) => {
                const pj = projects[pc.id] ?? { countdownId: '', outcome: 'auto' as const }
                const setPj = (patch: Partial<ProjectChoice>) => setProjects({ ...projects, [pc.id]: { ...pj, ...patch } })
                return (
                  <div key={pc.id} className="row tight">
                    <b>Progetto di {pc.name}:</b>
                    <select value={pj.countdownId} onChange={(e) => setPj({ countdownId: e.target.value })} aria-label={`Conto alla rovescia del progetto di ${pc.name}`}>
                      <option value="">Scegli il conto alla rovescia…</option>
                      {countdowns.map((c) => (
                        <option key={c.id} value={c.id} disabled={!!c.paused}>
                          {c.name} ({c.current}){c.paused ? ' · in pausa' : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      className="small ghost"
                      onClick={() => {
                        const name = `Progetto di ${pc.name}`
                        useStore.getState().addCountdown({ name, start: 6, current: 6, mode: 'standard', kind: 'progress', longTerm: false, trigger: 'Il progetto è compiuto', beats: {} })
                        const created = useStore.getState().countdowns.find((c) => c.name === name)
                        if (created) setPj({ countdownId: created.id })
                        setCampaignStamp(rollCommandStamp())
                      }}
                    >
                      + Nuovo (6)
                    </button>
                    <select value={pj.outcome} onChange={(e) => setPj({ outcome: e.target.value as RollOutcome | 'auto' })} aria-label="Avanzamento del progetto">
                      <option value="auto">Avanza di 1 (senza tiro)</option>
                      {(Object.keys(OUTCOME_LABEL) as RollOutcome[]).map((o) => (
                        <option key={o} value={o}>
                          Tiro: {outcomeLabel(o)} → −{projectTicks(o, guaranteed)}
                        </option>
                      ))}
                    </select>
                  </div>
                )
              })}
          {type === 'long' && alliesWithDice.length > 0 && (
            <label>
              <input type="checkbox" checked={restAllies} onChange={(e) => setRestAllies(e.target.checked)} /> Riposano anche i PNG alleati ({alliesWithDice.map((n) => n.name).join(', ')}): i dadi d’uso tornano pieni
            </label>
          )}
          <label>
            <input type="checkbox" checked={tickLongTerm && type === 'long'} disabled={type === 'short'} onChange={(e) => setTickLongTerm(e.target.checked)} /> Avanza i conti alla rovescia a lungo termine ({kind === 'extended' ? extendedTicks : type === 'short' ? '0' : '1'} tacche; base: solo riposo lungo)
          </label>
          <div className="callout fear">
            {noBenefit
              ? 'Riposo interrotto: nessuna Paura da interludio.'
              : `Il GM guadagna ${kind === 'extended' ? `1d6 × ${pcs.length} PG` : type === 'short' ? '1d4' : `1d4 + ${pcs.length}`} Paura. Il mondo non si ferma mentre gli eroi riposano.`}
          </div>
          <div className="row">
            {problem && <p role="alert">{problem}</p>}
            <button className="primary" onClick={apply}>
              Applica il riposo
            </button>
            <button onClick={onClose}>Annulla</button>
          </div>
        </>
      )}
      {maskSetupId && <Suspense fallback={<p role="status">Apro Solo una Maschera…</p>}><ShapeshifterSetupDialog pcId={maskSetupId} onClose={() => setMaskSetupId(null)} /></Suspense>}
    </Modal>
  )
}
