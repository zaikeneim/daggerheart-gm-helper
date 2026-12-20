/** Personaggi e tracce (PF, Stress, Armatura, Speranza) con le regole di traboccamento */
import { allyHopeProblem, spendAllyHope } from '../../rules/weredragon.ts'
import { CORE_POWERS } from '../../rules/corePowers.ts'
import { NAUSEA, nauseated } from '../../rules/terraIds.ts'
import { clamp, markStress } from '../../rules/damage.ts'
import { pcStats } from '../../rules/equipment.ts'
import { hfOf } from '../../rules/hopeFear.ts'
import { withNewPcs } from '../../rules/party.ts'
import { LAST_HP_MARKER } from '../../rules/sessionLog.ts'
import { newPc, hopeMax, LOG_LIMIT, PERSIST_KEY, type State, type StoreSet, type StoreGet } from '../core.ts'
import type { PC } from '../../types.ts'
import { coreIdentityPatch } from '../../rules/coreBonuses.ts'
import { conditionsOf, spendPcCosts, withEffects } from '../../rules/effects.ts'
import { classAction } from '../../rules/classActions.ts'
import { uid } from '../core.ts'
import { isBeastbound, upgradeCount } from '../../rules/companion.ts'
import { moveDomainCard } from '../../rules/domainCardMoves.ts'
import { prepareFuryBonus, rollFuryDamage } from '../../rules/umbraFury.ts'
import { rollCommandProblem, rollCommandStamp } from '../rollStateGuard.ts'
import { cursedActionProblem } from '../../rules/pcAction.ts'
import { resolveUmbraDeparture } from '../../rules/umbraDeparture.ts'
import { resolveWitheringBody } from '../../rules/witheringBody.ts'
import { applyArmorCostEvent } from '../../rules/armorCostEvents.ts'

export const pcsSlice = (set: StoreSet, get: StoreGet): Pick<State, 'addPc' | 'importPcs' | 'updatePc' | 'removePc' | 'markPc' | 'updatePcHf' | 'togglePcCondition' | 'usePcAbility' | 'actPcClass' | 'actPcCard'> => ({
  actPcCard: (id, move) => {
    const pc = get().pcs.find((p) => p.id === id)
    if (!pc) return 'Personaggio non trovato.'
    const result = moveDomainCard(pc, move)
    if (result.problem || !result.pc) return result.problem ?? 'Scambio non disponibile.'
    let next = result.pc
    let consequence = ''
    if ((result.stress ?? 0) > 0 && next.stressMarked === next.stressMax && next.hf?.wolfForm) {
      const scars = prepareFuryBonus(next, get().campaign)
      const problem = scars.problem ?? rollCommandProblem(rollCommandStamp(get), get, PERSIST_KEY)
      if (problem) return problem
      const rampage = rollFuryDamage(next, scars.bonus)
      next = { ...next, hf: { ...next.hf, wolfForm: false } }
      consequence = ` — ${rampage.note}`
    }
    set((s) => ({ pcs: s.pcs.map((p) => p.id === id ? next : p) }))
    if (result.note) get().addLog('note', result.note + consequence)
    return null
  },
  actPcClass: (id, action) => {
    const actor = get().pcs.find((p) => p.id === id)
    const scars = actor ? prepareFuryBonus(actor, get().campaign) : { bonus: 0 }
    const problem = scars.problem ?? (actor?.hf?.wolfForm ? rollCommandProblem(rollCommandStamp(get), get, PERSIST_KEY) : null)
    if (problem) return { problem }
    // Alleato potente: la sua riserva entra nel costo dello stesso privilegio, con un'unica modifica dello stato
    const ally = action.kind === 'corePower' ? action.request.allyHope ?? 0 : 0
    if (ally) {
      const power = action.kind === 'corePower' ? CORE_POWERS.find((p) => p.id === action.request.powerId) : undefined
      const allyProblem = allyHopeProblem(get().campaign, actor, ally, power?.costs?.hope ?? 0, action.kind === 'corePower' && action.request.allyFar === true)
      if (allyProblem) return { problem: allyProblem }
    }
    const result = classAction(get().pcs, id, action, () => uid('class-die'), Math.random, get().combat)
    if (result.problem) return { problem: result.problem }
    const before = get().pcs.find((p) => p.id === id)
    const after = result.pcs?.find((p) => p.id === id)
    if (before?.hf?.wolfForm && after && after.stressMarked > before.stressMarked && after.stressMarked === after.stressMax) {
      const rampage = rollFuryDamage(after, scars.bonus)
      result.pcs = result.pcs!.map((p) => p.id === id ? { ...p, hf: { ...p.hf, wolfForm: false } } : p)
      result.note = `${result.note ?? before.name} — ${rampage.note}`
    }
    if (result.pcs) set({ pcs: result.pcs, ...(result.combat ? { combat: result.combat } : {}), ...(ally ? { campaign: spendAllyHope(get().campaign, ally) } : {}) })
    if (ally) result.note = `${result.note ?? ''} · ${ally} Speranze dell’alleato potente nel costo`
    if (result.note) get().addLog('note', result.note)
    return { value: result.value, sides: result.sides }
  },
  addPc: () => {
    const pc = newPc()
    // con un gruppo proprio, l'avventura attiva accoglie anche i PG nuovi
    set((s) => ({ pcs: [...s.pcs, pc], campaign: withNewPcs(s.campaign, [pc.id]) }))
    return pc.id
  },
  importPcs: (pcs) => set((s) => ({ pcs: [...s.pcs, ...pcs.map((pc) => {
    const result = resolveUmbraDeparture(pc, s.campaign, pc.permanentDeparture)
    return result.departure ? { ...pc, permanentDeparture: result.departure, ...(hopeMax(pc) === 0 ? { hope: 0 } : {}) } : pc
  })], campaign: withNewPcs(s.campaign, pcs.map((p) => p.id)) })),
  updatePc: (id, patch) => {
    const state = get(), matches = state.pcs.filter((p) => p?.id === id)
    if (typeof id !== 'string' || !id.trim() || matches.length !== 1) return 'Personaggio non trovato o identificatore ambiguo.'
    if (!patch || typeof patch !== 'object' || Array.isArray(patch) || patch.id !== undefined && patch.id !== id) return 'Modifica del personaggio non valida.'
    const previous = matches[0]
    let next: PC
    try { next = { ...previous, ...coreIdentityPatch(previous, patch) } }
    catch { return 'Dati del personaggio non validi: nessuna modifica applicata.' }
    const departure = resolveUmbraDeparture(next, state.campaign, previous.permanentDeparture)
    if (departure.problem) return departure.problem
    // Un morto storico non acquista una perdita del corpo cambiando modello o correggendo altri campi.
    const body: ReturnType<typeof resolveWitheringBody> = !previous.dead && next.dead || previous.witheringBody !== undefined
      ? resolveWitheringBody(next, state.campaign, previous.witheringBody) : {}
    if (body.problem) return body.problem
    if (patch.permanentDeparture !== undefined && (!departure.departure || patch.permanentDeparture?.pcId !== departure.departure.pcId || patch.permanentDeparture.kind !== departure.departure.kind || patch.permanentDeparture.permanent !== true)) return 'La modifica non può sostituire o creare un’uscita permanente non autorizzata.'
    if (patch.witheringBody !== undefined && (!body.record || patch.witheringBody?.pcId !== body.record.pcId || patch.witheringBody.tokensAtDeath !== body.record.tokensAtDeath || patch.witheringBody.permanent !== true)) return 'La modifica non può sostituire o creare una perdita del corpo non autorizzata.'
    if (departure.departure) next.permanentDeparture = departure.departure
    else delete next.permanentDeparture
    if (body.record) next.witheringBody = body.record
    else delete next.witheringBody
    if (next.permanentDeparture && hopeMax(next) === 0) next.hope = 0
    const notes = [departure.note, body.note].filter((note): note is string => !!note)
    set({ pcs: state.pcs.map((p) => p.id === id ? next : p), ...(notes.length ? { log: [{ id: uid('log'), ts: Date.now(), kind: 'note' as const, text: notes.join('; ') }, ...state.log].slice(0, LOG_LIMIT) } : {}) })
    return null
  },
  removePc: (id) => set((s) => ({ pcs: s.pcs.filter((p) => p.id !== id) })),
  usePcAbility: (id, use) => {
    const owner = get().pcs.find((p) => p.id === id)
    const targetId = use.targetId ?? id
    if (!owner || !get().pcs.some((p) => p.id === targetId)) return 'Personaggio non trovato.'
    const blocked = cursedActionProblem(owner)
    if (blocked) return blocked
    const result = spendPcCosts(owner, use.costs, pcStats(owner).armorScore)
    if (result.problem) return result.problem
    let paid = result.pc!
    let consequence = ''
    if ((use.costs.stress ?? 0) > 0 && paid.stressMarked === paid.stressMax && paid.hf?.wolfForm) {
      const scars = prepareFuryBonus(paid, get().campaign)
      const problem = scars.problem ?? rollCommandProblem(rollCommandStamp(get), get, PERSIST_KEY)
      if (problem) return problem
      const rampage = rollFuryDamage(paid, scars.bonus)
      paid = { ...paid, hf: { ...paid.hf, wolfForm: false } }
      consequence = ` — ${rampage.note}`
    }
    set((s) => ({ pcs: s.pcs.map((p) => {
      const next = p.id === id ? paid : p
      return p.id === targetId && use.effects?.length ? withEffects(next, use.effects) : next
    }) }))
    const costs = [use.costs.hope && `${use.costs.hope} Speranza`, use.costs.stress && `${use.costs.stress} Stress`, use.costs.armor && `${use.costs.armor} Armatura`, ...Object.entries(use.costs.resources ?? {}).map(([key, n]) => `${n} ${owner.resources?.find((r) => r.id === key)?.name ?? key}`)].filter(Boolean)
    get().addLog('note', `${owner.name}: ${use.name}${costs.length ? ` (costo: ${costs.join(', ')})` : ''}${consequence}`)
    return null
  },

  markPc: (id, track, delta, reason) => {
    const pc = get().pcs.find((p) => p.id === id)
    if (!pc || delta === 0) return
    const patch: Partial<PC> = {}
    const notes: string[] = []
    if (track === 'hp') {
      patch.hpMarked = clamp(pc.hpMarked + delta, 0, pc.hpMax)
      if (delta > 0 && patch.hpMarked === pc.hpMax && pc.hpMarked < pc.hpMax) notes.push(`${LAST_HP_MARKER}: mossa finale!`)
      if (delta < 0 && pc.unconscious) patch.unconscious = false
      // Nauseato termina quando il PG subisce PF
      if (delta > 0 && nauseated(pc)) patch.effects = pc.effects!.filter((e) => !e.id.startsWith(NAUSEA))
    } else if (track === 'stress') {
      if (delta > 0) {
        const r = markStress({ marked: pc.stressMarked, max: pc.stressMax }, delta)
        patch.stressMarked = r.stressMarked
        if (r.hpOverflow) {
          patch.hpMarked = clamp(pc.hpMarked + r.hpOverflow, 0, pc.hpMax)
          notes.push('Stress pieno: segna 1 PF')
        }
        if (r.stressMarked === pc.stressMax) notes.push('ora è Vulnerabile per Stress pieno')
        // Hope & Fear: all'ultimo Stress in Forma di Lupo scatta la Furia Ululante
        if (r.stressMarked === pc.stressMax && pc.hf?.wolfForm) {
          const scars = prepareFuryBonus(pc, get().campaign)
          const problem = scars.problem ?? rollCommandProblem(rollCommandStamp(get), get, PERSIST_KEY)
          if (problem) {
            void import('../../components/ui/dialogStore.ts').then(({ notify }) => notify(problem, { kind: 'warning' }))
            return
          }
          const rampage = rollFuryDamage(pc, scars.bonus)
          patch.hf = { ...pc.hf, wolfForm: false }
          notes.push(rampage.note)
        }
      } else {
        patch.stressMarked = clamp(pc.stressMarked + delta, 0, pc.stressMax)
      }
    } else if (track === 'armor') {
      patch.armorMarked = clamp(pc.armorMarked + delta, 0, pcStats(pc).armorScore)
    } else {
      if (delta > 0 && nauseated(pc)) notes.push('Nauseato: nessuna Speranza guadagnata')
      patch.hope = clamp(pc.hope + (delta > 0 && nauseated(pc) ? 0 : delta), 0, hopeMax(pc))
    }
    // Druido: all'ultimo PF la Forma Bestiale termina subito
    const lastHp = (patch.hpMarked ?? pc.hpMarked) >= pc.hpMax && pc.hpMarked < pc.hpMax
    if (lastHp && pc.beastform) patch.beastform = null
    if (lastHp && isBeastbound(pc) && pc.companion && upgradeCount(pc.companion, 'bonded')) {
      patch.classState = { ...pc.classState, companionBond: { id: uid('last-hp'), used: false } }
      notes.push('Legame del compagno disponibile prima della mossa di morte')
    }
    const armorEvent = applyArmorCostEvent(pc, { ...pc, ...patch }, { hopeSpent: track === 'hope' && delta < 0 ? pc.hope - patch.hope! : 0, armorSlotsMarked: track === 'armor' && delta > 0 ? patch.armorMarked! - pc.armorMarked : 0 })
    if (!armorEvent.pc) {
      void import('../../components/ui/dialogStore.ts').then(({ notify }) => notify(armorEvent.problem, { kind: 'warning' }))
      return
    }
    get().updatePc(id, armorEvent.pc)
    if (lastHp && pc.beastform) get().addLog('damage', `${pc.name} esce dalla Forma Bestiale (${pc.beastform.name}): ultimo PF`)
    if (reason || patch.hf) {
      const label = { hp: 'PF', stress: 'Stress', armor: 'Caselle Armatura', hope: 'Speranza' }[track]
      const verb = track === 'hope' ? (delta > 0 ? 'guadagna' : 'spende') : delta > 0 ? 'segna' : 'libera'
      get().addLog(track === 'hope' ? 'hope' : 'damage', `${pc.name} ${verb} ${Math.abs(delta)} ${label} (${reason ?? 'manuale'})${notes.length ? ' — ' + notes.join(', ') : ''}`)
    }
  },
  updatePcHf: (id, patch) => set((s) => ({ pcs: s.pcs.map((p) => {
    if (p.id !== id) return p
    const before = hfOf(p), hf = { ...before, ...patch }
    if (patch.transformation !== undefined && patch.transformation !== before.transformation && patch.transformation !== 'werewolf') hf.wolfForm = false
    return { ...p, ...coreIdentityPatch(p, { hf }) }
  }) })),
  togglePcCondition: (id, c) => {
    const pc = get().pcs.find((p) => p.id === id)
    if (!pc) return
    const has = pc.conditions.includes(c)
    if (!has && conditionsOf(pc).includes(c)) return
    get().updatePc(id, { conditions: has ? pc.conditions.filter((x) => x !== c) : [...pc.conditions, c] })
  },
})
