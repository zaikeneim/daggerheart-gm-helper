import { cursedActionProblem } from './pcAction.ts'
import type { Countdown, PC } from '../types.ts'
import type { PrintedCard } from '../import/printedCards.ts'
import { MAX_HOPE, tierOfLevel } from './constants.ts'
import { companionHopeBonus } from './companion.ts'
import { effectsOf } from './effects.ts'
import { spendPcCosts } from './pcCosts.ts'
import { rollDie, type Rng } from './dice.ts'
import { oasisSource } from './hfHeritage.ts'
import { hfOf } from './hopeFear.ts'
import { hasClass } from './classAccess.ts'
import { patronTribute } from './patronRecovery.ts'
import { addSlayerDie, martialTrainer } from './coreTactics.ts'
import { reanimatedRestProblem } from './reanimatedRest.ts'
import { changeShapeshifter } from './shapeshifter.ts'
import { craftUpgrade, type MotherboardState } from './motherboard.ts'
import { resolveLycanthropyRest } from './lycanthropy.ts'
import { restoreReanimatedLoadout } from './reanimatedLoadout.ts'
import { MAX_LOADOUT } from './equipment.ts'
import { activeCoreCard } from './coreCardRules.ts'

export type RestType = 'short' | 'long'
export type MoveKey = 'wounds' | 'stress' | 'armor' | 'prepare' | 'prepareTogether' | 'project' | 'tribute' | 'martialTraining' | 'feast' | 'shapeshift' | 'watch' | 'craft' | 'lycanthropy' | 'reanimatedLoadout' | 'locateEcho' | 'forage' | 'none'
export interface DowntimeMove { key: MoveKey; targetId?: string; tableValue?: number; recoverySourceId?: string; forage?: { value?: number; choice: number }; /** Oasi: la fonte Desertica fa ripetere il d4 della mossa; si tiene il più alto */ oasis?: { sourceId: string; value?: number }; designId?: string; shapeshift?: { ancestry: string; feature: 0 | 1 }; echo?: { direction: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SO' | 'O' | 'NO'; closestConfirmed: boolean } }
export interface MotherboardDowntime { state: MotherboardState; lattice: Record<string, boolean>; makeId?: () => string }
export interface ExtraDowntime { count: number; source: string }
export const targetsAlly = (key: MoveKey) => key === 'wounds' || key === 'armor'
export function downtimeSlots(pc: PC): number {
  return 2 + Math.min(6, effectsOf(pc).reduce((n, e) => n + (Number.isSafeInteger(e.restMoves) ? Math.max(0, e.restMoves!) : 0), 0))
}

/** Tutte le scelte sono validate prima dei tiri: nessuna scrittura parziale al tavolo. */
export function applyDowntimeMoves(pcs: PC[], restingIds: string[], choices: Record<string, DowntimeMove[]>, type: RestType, extras: Record<string, ExtraDowntime> = {}, rng: Rng = Math.random, remains: Record<string, boolean> = {}, cards: PrintedCard[] = [], umbra = false, motherboard?: MotherboardDowntime, countdowns?: Countdown[], journey = false): { pcs?: PC[]; motherboard?: MotherboardState; countdowns?: Countdown[]; transformedIds?: string[]; notes: string[]; problem?: string } {
  const resting = new Set(restingIds)
  const fail = (problem: string) => ({ notes: [] as string[], problem })
  const group = pcs.filter((p) => resting.has(p.id))
  const recoveryCosts = new Map<string, number>()
  for (const pc of group) {
    const moves = choices[pc.id] ?? []
    const recovery = moves.filter((m) => m.recoverySourceId !== undefined)
    if (recovery.length > 1) return fail('Recupero consente una sola mossa lunga per partecipante durante il riposo breve.')
    for (const move of recovery) {
      const source = group.find((p) => p.id === move.recoverySourceId && !p.dead && !p.unconscious && activeCoreCard(p, 'recovery'))
      if (type !== 'short' || !source || ['none', 'forage'].includes(move.key)) return fail('Recupero richiede un riposo breve e una fonte cosciente presente con la carta in dotazione.')
      if (source.id !== pc.id) recoveryCosts.set(source.id, (recoveryCosts.get(source.id) ?? 0) + 1)
    }
  }
  for (const [id, cost] of recoveryCosts) if (group.find((p) => p.id === id)!.hope < cost) return fail('La fonte di Recupero non ha abbastanza Speranza per gli alleati scelti.')
  const lycanthropy = countdowns !== undefined ? resolveLycanthropyRest(pcs, countdowns, restingIds, choices) : undefined
  if (lycanthropy?.problem) return fail(lycanthropy.problem)
  if (countdowns === undefined && group.some((pc) => choices[pc.id]?.some((m) => m.key === 'lycanthropy'))) return fail('Verifica il conto di licantropia prima di consumare la mossa.')
  let crafted = motherboard?.state
  const plannedIds = new Set<string>()
  // Oasi: un solo dado per fonte Desertica che partecipa al riposo breve, solo per mosse con il d4
  const oases = group.flatMap((pc) => (choices[pc.id] ?? []).flatMap((m) => m.oasis ? [{ m, pc }] : []))
  for (const { m } of oases) {
    const source = group.find((p) => p.id === m.oasis?.sourceId)
    if (type !== 'short' || !['wounds', 'stress', 'armor'].includes(m.key) || !source || !oasisSource(source) || m.oasis!.value !== undefined && (!Number.isInteger(m.oasis!.value) || m.oasis!.value < 1 || m.oasis!.value > 4)) return fail('Oasi: solo nel riposo breve, su una mossa con il d4, con una fonte Desertica che riposa e un d4 valido.')
  }
  if (new Set(oases.map(({ m }) => m.oasis!.sourceId)).size !== oases.length) return fail('Oasi: un solo dado ripetuto per fonte e per riposo.')
  for (const pc of group) {
    const extra = extras[pc.id]
    if (extra && (!Number.isSafeInteger(extra.count) || extra.count < 0 || extra.count > 4 || (extra.count > 0 && !extra.source.trim()))) return fail('Le mosse aggiuntive del GM richiedono una quantità valida (0–4) e una fonte.')
    const moves = choices[pc.id] ?? []
    const forageMoves = moves.filter((m) => m.key === 'forage')
    if (forageMoves.length > 1 || forageMoves.length && (!activeCoreCard(pc, 'forager') || pc.unconscious || pc.dead)) return fail('Foraggiare richiede la carta attiva e una sola mossa aggiuntiva per riposo.')
    if (forageMoves.length && pc.items.filter((i) => i.id.startsWith('forage:')).reduce((n, i) => n + i.quantity, 0) >= 5) return fail('Puoi trasportare al massimo cinque scorte ottenute con Foraggiare.')
    for (const m of forageMoves) if (!m.forage || !Number.isInteger(m.forage.choice) || m.forage.choice < 1 || m.forage.choice > 5 || m.forage.value !== undefined && (!Number.isInteger(m.forage.value) || m.forage.value < 1 || m.forage.value > 6)) return fail('Foraggiare: scegli l’opzione per un 6 e un d6 valido, se inserito.')
    if (moves.length - forageMoves.length > downtimeSlots(pc) + (extra?.count ?? 0)) return fail(`${pc.name}: troppe mosse per questo riposo.`)
    if (motherboard?.state.enabled && moves.some((m) => m.key !== 'none') && motherboard.lattice[pc.id] !== true) return fail(`${pc.name}: conferma l’accesso al Reticolo tramite briglia o altri mezzi prima delle mosse di interludio.`)
    const loadoutMoves = moves.filter((m) => m.key === 'reanimatedLoadout').length
    if (loadoutMoves) {
      const restored = restoreReanimatedLoadout(pc, loadoutMoves)
      if (!restored.pc) return fail(`${pc.name}: ${restored.problem}`)
      if (loadoutMoves > MAX_LOADOUT - (pc.reanimatedLoadoutMax ?? MAX_LOADOUT)) return fail(`${pc.name}: hai scelto più mosse dei punti di dotazione da recuperare.`)
    }
    const tributes = moves.filter((m) => m.key === 'tribute').length
    if (tributes) {
      if (!hasClass(pc, 'warlock')) return fail('Il Tributo richiede il Warlock.')
      const favor = hfOf(pc).favor, gain = patronTribute(pc).gain
      if (!Number.isSafeInteger(favor) || favor < 0 || !Number.isSafeInteger(gain) || gain > (Number.MAX_SAFE_INTEGER - favor) / tributes) return fail('Favore non rappresentabile: correggi riserva o tratto prima del riposo.')
    }
    let plannedShape = pc
    for (const move of moves) {
      if (!['wounds', 'stress', 'armor', 'prepare', 'prepareTogether', 'project', 'tribute', 'martialTraining', 'feast', 'shapeshift', 'watch', 'craft', 'lycanthropy', 'reanimatedLoadout', 'locateEcho', 'forage', 'none'].includes(move.key)) return fail('Mossa di riposo non valida.')
      if (move.key === 'none') continue
      if (pc.dead) return fail(`${pc.name} non può effettuare mosse: il riposo non resuscita i morti.`)
      const blocked = cursedActionProblem(pc)
      if (blocked && (!['wounds', 'stress', 'armor', 'prepare', 'reanimatedLoadout'].includes(move.key) || (move.targetId ?? pc.id) !== pc.id)) return fail(blocked)
      if (move.key === 'locateEcho' && (journey !== true || pc.dead !== false || pc.unconscious !== false || !move.echo || typeof move.echo !== 'object' || Array.isArray(move.echo) || move.echo.closestConfirmed !== true || !['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'].includes(move.echo.direction))) return fail('Individuare gli Echi richiede il Cammino, un PG cosciente e la direzione del santuario più vicino con un’Eco confermata dal GM.')
      if (move.key === 'watch' && (!umbra || pc.unconscious)) return fail('Veglia richiede L’Era di Umbra e una sentinella cosciente durante il riposo.')
      const targetId = move.targetId ?? pc.id
      const target = group.find((p) => p.id === targetId)
      if (!target || target.dead) return fail(`${pc.name}: destinatario non disponibile nel gruppo che riposa.`)
      if (move.key === 'wounds') {
        const problem = reanimatedRestProblem(group, [target.id], remains)
        if (problem) return fail(problem)
      }
      if (targetId !== pc.id && !targetsAlly(move.key)) return fail('Solo curare PF e riparare armature possono avere un destinatario alleato.')
      if (move.key === 'craft') {
        if (!crafted?.enabled || !move.designId || pc.unconscious) return fail(`${pc.name}: creazione Ikonis non disponibile; scegli un progetto con un PG cosciente e il modulo attivo.`)
        let id = `planned-craft:${pc.id}:${plannedIds.size}`
        while (crafted.pcs[pc.id]?.upgrades.some((u) => u.id === id)) id += '_'
        const result = craftUpgrade(crafted, pc, move.designId, id)
        if (!result.state) return fail(`${pc.name}: ${result.problem}`)
        crafted = result.state
        plannedIds.add(id)
      }
      if (move.key === 'shapeshift') {
        if (!move.shapeshift) return fail(`${pc.name}: scegli l’origine e il privilegio di Cambiare Forma.`)
        const changed = changeShapeshifter(plannedShape, move.shapeshift, cards)
        if (!changed.pc) return fail(`${pc.name}: ${changed.problem ?? 'Cambiare Forma non disponibile.'}`)
        plannedShape = changed.pc
      }
      if (type === 'short' && move.key === 'project' && !move.recoverySourceId) return fail('Lavorare a un progetto richiede un riposo lungo o la singola mossa di Recupero.')
      if (move.key === 'martialTraining' && !group.some(martialTrainer)) return fail('Addestramento Marziale richiede uno Sterminatore a Maestria presente nel riposo.')
      if (type === 'short' && ['wounds', 'stress', 'armor'].includes(move.key) && move.tableValue !== undefined && (!Number.isInteger(move.tableValue) || move.tableValue < 1 || move.tableValue > 4)) return fail('Il valore del d4 deve essere compreso tra 1 e 4.')
      if (move.key === 'prepareTogether' && !group.some((p) => p.id !== pc.id && !p.dead && choices[p.id]?.some((m) => m.key === 'prepareTogether'))) return fail('Prepararsi insieme richiede almeno due PG che scelgano questa mossa.')
    }
  }
  const notes: string[] = [...lycanthropy?.notes ?? []]
  if (crafted && plannedIds.size) crafted = { ...crafted, pcs: Object.fromEntries(Object.entries(crafted.pcs).map(([id, p]) => [id, { ...p, upgrades: p.upgrades.map((u) => plannedIds.has(u.id) ? { ...u, id: (motherboard?.makeId ?? (() => crypto.randomUUID()))() } : u) }])) }
  const updated = new Map(pcs.map((p) => [p.id, p]))
  for (const [id, cost] of recoveryCosts) {
    const p = updated.get(id)!, paid = spendPcCosts(p, { hope: cost }, 0)
    if (!paid.pc) return fail(`${p.name}: ${paid.problem}`)
    updated.set(id, paid.pc); notes.push(`${p.name}: Recupero per gli alleati, ${cost} Speranze`)
  }
  for (const actor of group) {
    const extra = extras[actor.id]
    if (extra?.count) notes.push(`${actor.name}: ${extra.count} mosse aggiuntive, deroga GM (${extra.source.trim()})`)
    for (const move of choices[actor.id] ?? []) {
      const pc = updated.get(actor.id)!
      const target = updated.get(move.targetId ?? actor.id)!
      if (move.key === 'none') continue
      const longMove = type === 'long' || !!move.recoverySourceId
      let die = !longMove && ['wounds', 'stress', 'armor'].includes(move.key) ? move.tableValue ?? rollDie(4, rng) : 0
      if (move.oasis && die) {
        const again = move.oasis.value ?? rollDie(4, rng)
        notes.push(`${actor.name}: Oasi di ${updated.get(move.oasis.sourceId)?.name ?? 'una fonte'}, d4 ${die} e ${again}: tiene ${Math.max(die, again)}`)
        die = Math.max(die, again)
      }
      const amount = longMove ? Infinity : die ? die + tierOfLevel(actor.level) : 0
      const forWho = target.id === actor.id ? actor.name : `${actor.name} → ${target.name}`
      switch (move.key) {
        case 'locateEcho': notes.push(`${pc.name}: Individuare gli Echi dell’Anima, santuario più vicino con un’Eco verso ${move.echo!.direction} (una mossa di Interludio). Cercatori vicini possono apprendere la direzione generale del Ricettacolo; decide il GM.`); break
        case 'reanimatedLoadout': {
          const restored = restoreReanimatedLoadout(pc, 1)
          if (!restored.pc) return fail(`${pc.name}: ${restored.problem}`)
          updated.set(pc.id, restored.pc)
          if (restored.note) notes.push(restored.note)
          break
        }
        case 'craft': notes.push(`${pc.name}: crea ${crafted!.designs.find((d) => d.id === move.designId)!.name}, materiali spesi (una mossa di Interludio)`); break
        case 'watch': notes.push(`${pc.name}: Veglia (una mossa di Interludio)`); break
        case 'shapeshift': {
          if (!move.shapeshift) return fail(`${pc.name}: scegli l’origine e il privilegio di Cambiare Forma.`)
          const changed = changeShapeshifter(pc, move.shapeshift, cards)
          if (!changed.pc) return fail(`${pc.name}: ${changed.problem ?? 'Cambiare Forma non disponibile.'}`)
          updated.set(pc.id, changed.pc)
          notes.push(`${pc.name}: Cambiare Forma, ${changed.pc.ancestry} · privilegio ${move.shapeshift.feature + 1} (una mossa di Interludio)`)
          break
        }
        case 'wounds': {
          const comfort = type === 'short' && target.id !== pc.id && !!activeCoreCard(pc, 'soothingSpeech')
          const cleared = Math.min(target.hpMarked, amount + Number(comfort))
          updated.set(target.id, { ...target, hpMarked: target.hpMarked - cleared, ...(cleared ? { unconscious: false } : {}) })
          notes.push(`${forWho}: libera ${cleared} PF${cleared && hfOf(target).transformation === 'reanimated' ? ' (Rianimato: resti recenti confermati)' : ''}`)
          if (comfort && (hfOf(pc).transformation !== 'reanimated' || remains[pc.id] === true)) { const self = updated.get(pc.id)!; updated.set(pc.id, { ...self, hpMarked: Math.max(0, self.hpMarked - 2), unconscious: self.hpMarked > 2 ? self.unconscious : false }); notes.push(`${pc.name}: Parole di Conforto, recupera fino a 2 PF`) }
          break
        }
        case 'stress': {
          const cleared = Math.min(pc.stressMarked, amount)
          updated.set(pc.id, { ...pc, stressMarked: pc.stressMarked - cleared })
          notes.push(`${pc.name}: libera ${cleared} Stress`)
          break
        }
        case 'armor': {
          const cleared = Math.min(target.armorMarked, amount)
          updated.set(target.id, { ...target, armorMarked: target.armorMarked - cleared })
          notes.push(`${forWho}: ripara ${cleared} Caselle Armatura`)
          if (target.id === pc.id && activeCoreCard(pc, 'armorer')) for (const ally of group.filter((p) => p.id !== pc.id && !p.dead)) { const current = updated.get(ally.id)!; updated.set(ally.id, { ...current, armorMarked: Math.max(0, current.armorMarked - 1) }); notes.push(`${ally.name}: Armaiolo di ${pc.name}, ripara fino a 1 Casella Armatura`) }
          break
        }
        case 'forage': {
          const rolled = move.forage!.value ?? rollDie(6, rng)
          const value = rolled === 6 ? move.forage!.choice : rolled
          const names = ['Cibo unico', 'Bella reliquia', 'Runa arcana', 'Fiala curativa', 'Portafortuna']
          const texts = ['Rimuovi 2 Stress.', 'Ottieni 2 Speranze.', '+2 al prossimo Tiro Incantesimo.', 'Cura 2 PF.', 'Permette di ripetere un tiro di dado scelto.']
          updated.set(pc.id, { ...pc, items: [...pc.items, { id: `forage:${crypto.randomUUID()}`, name: names[value - 1], text: texts[value - 1], quantity: 1, kind: 'consumable' }] })
          notes.push(`${pc.name}: Foraggiare, d6 ${rolled}, ottiene ${names[value - 1]}`)
          break
        }
        case 'prepare':
        case 'prepareTogether': {
          const gain = move.key === 'prepare' ? 1 : 2
          updated.set(pc.id, { ...pc, hope: Math.min(Math.max(0, MAX_HOPE - pc.scars) + companionHopeBonus(pc), pc.hope + gain) })
          notes.push(`${pc.name}: si prepara${gain === 2 ? ' insieme agli alleati' : ''} (+${gain} Speranza)`)
          break
        }
        case 'project': notes.push(`${pc.name} lavora a un progetto`); break
        case 'martialTraining':
          updated.set(pc.id, addSlayerDie(pc))
          notes.push(`${pc.name}: Addestramento Marziale, +1 d6 dello Sterminatore (entro il limite della riserva)`)
          break
        case 'tribute': {
          const hf = hfOf(pc), gain = patronTribute(pc).gain
          updated.set(pc.id, { ...pc, hf: { ...pc.hf, favor: hf.favor + gain } })
          notes.push(`${pc.name}: Tributo (+${gain} Favore)`)
          break
        }
      }
    }
  }
  if (type === 'long') for (const p of group) {
    const pc = updated.get(p.id)!
    if (pc.unconscious && !pc.dead) {
      updated.set(pc.id, { ...pc, unconscious: false })
      notes.push(`${pc.name}: riprende i sensi con il riposo lungo`)
    }
  }
  return { pcs: pcs.map((p) => updated.get(p.id)!), ...(plannedIds.size ? { motherboard: crafted } : {}), ...(lycanthropy ? { countdowns: lycanthropy.countdowns, transformedIds: lycanthropy.transformedIds } : {}), notes }
}
