import type { DomainCard, PC } from '../types.ts'
import { applyLevelUp, isMilestone, levelUpProblems, type LevelUpChoices, type Pick } from './leveling.ts'
import { coreIdentityPatch } from './coreBonuses.ts'
import { effectiveLoadoutMax, loadoutCount } from './loadoutCapacity.ts'
import { t } from '../i18n/i18n.ts'

export interface JourneyEchoState { echoes: { id: string; name: string; sanctuary: string }[] }
export interface JourneyEchoPlan { picks: Pick[]; choices: LevelUpChoices }
export interface JourneyEchoRequest { confirmed: boolean; name: string; sanctuary: string; plans: Record<string, JourneyEchoPlan> }
export interface JourneyEchoResult { state?: JourneyEchoState; pcs?: PC[]; notes?: string[]; problem?: string }
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const text = (x: unknown): x is string => typeof x === 'string' && !!x.trim()
const key = (x: string) => x.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase()
const sourceKey = (name: string, sanctuary: string) => JSON.stringify([key(name), key(sanctuary)])

function groupProblem(pcs: PC[], ids: string[], count: number): string | undefined {
  if (!Array.isArray(pcs) || !Array.isArray(ids) || !ids.length || ids.some((id) => !text(id)) || new Set(ids).size !== ids.length) return t('Scegli membri del gruppo esistenti, diversi e con identità valide.')
  if (pcs.some((pc) => !object(pc) || !text(pc.id)) || new Set(pcs.map((pc) => pc.id)).size !== pcs.length) return t('Le identità dei PG sono mancanti o duplicate.')
  for (const id of ids) {
    const pc = pcs.find((p) => p.id === id)
    if (!pc || !Number.isSafeInteger(pc.level) || pc.level !== count) return t('Ogni membro del gruppo deve avere un livello pari agli Echi già registrati.')
  }
}
function stateProblem(state: JourneyEchoState): string | undefined {
  if (!object(state) || !Array.isArray(state.echoes) || state.echoes.length < 1 || state.echoes.length > 10) return t('Registra da uno a dieci Echi, incluso quello iniziale.')
  if (state.echoes.some((echo) => !object(echo) || !text(echo.id) || !text(echo.name) || typeof echo.sanctuary !== 'string')) return t('Identità, nome o santuario di un’Eco non validi.')
  if (new Set(state.echoes.map((echo) => echo.id)).size !== state.echoes.length || new Set(state.echoes.map((echo) => sourceKey(echo.name, echo.sanctuary))).size !== state.echoes.length) return t('Echi duplicati: una stessa sorgente non concede un altro avanzamento.')
}
function identifiers(pcs: PC[], state?: JourneyEchoState): Set<string> {
  return new Set([...(state?.echoes.map((e) => e.id) ?? []), ...pcs.flatMap((pc) => [pc.id, ...(pc.domainCards ?? []).map((card) => card.id), ...(pc.pendingDomainChoices ?? []).map((slot) => slot.id)])])
}
function allocate(makeId: () => string, used: Set<string>): string {
  const id = makeId()
  if (!text(id) || used.has(id)) throw new Error(t('Il generatore ha restituito un identificativo mancante o già usato.'))
  used.add(id)
  return id
}

/** Registra una storia dichiarata dal GM; non ricostruisce avanzamenti e non cambia le schede. */
export function initializeJourneyEchoes(pcs: PC[], groupIds: string[], names: string[], makeId: () => string): JourneyEchoResult {
  if (!Array.isArray(names) || names.length < 1 || names.length > 10 || names.some((name) => !text(name)) || new Set(names.map(key)).size !== names.length) return { problem: t('Indica da uno a dieci Echi già posseduti, con nomi diversi e non vuoti.') }
  const problem = groupProblem(pcs, groupIds, names.length)
  if (problem) return { problem }
  if (typeof makeId !== 'function') return { problem: t('Generatore degli identificativi non valido.') }
  try {
    const used = identifiers(pcs)
    return { state: { echoes: names.map((name) => ({ id: allocate(makeId, used), name: name.trim(), sanctuary: '' })) } }
  } catch (error) { return { problem: error instanceof Error ? error.message : t('Registrazione degli Echi non riuscita.') } }
}

/** HF p. 183: una nuova Eco concede un vero avanzamento a ciascun membro dichiarato. */
export function prepareJourneyEcho(state: JourneyEchoState, pcs: PC[], groupIds: string[], library: DomainCard[], request: JourneyEchoRequest, makeId: () => string): JourneyEchoResult {
  const invalidState = stateProblem(state)
  if (invalidState) return { problem: invalidState }
  const invalidGroup = groupProblem(pcs, groupIds, state.echoes.length)
  if (invalidGroup) return { problem: invalidGroup }
  if (state.echoes.length === 10) return { problem: t('Le dieci Echi sono già registrate: il gruppo è al livello massimo.') }
  if (!object(request) || request.confirmed !== true || !text(request.name) || !text(request.sanctuary) || !object(request.plans)) return { problem: t('Conferma nome, santuario e avanzamenti di questa nuova Eco.') }
  if (state.echoes.some((echo) => sourceKey(echo.name, echo.sanctuary) === sourceKey(request.name, request.sanctuary))) return { problem: t('Questa Eco nello stesso santuario è già registrata: nessun secondo avanzamento.') }
  const planIds = Object.keys(request.plans)
  if (planIds.length !== groupIds.length || planIds.some((id) => !groupIds.includes(id)) || groupIds.some((id) => !Object.hasOwn(request.plans, id))) return { problem: t('Gli avanzamenti devono riguardare esattamente tutti i membri del gruppo.') }
  if (!Array.isArray(library) || typeof makeId !== 'function') return { problem: t('Compendio o generatore degli identificativi non validi.') }
  // Prima si risolve l’intero gruppo con ricevute locali; solo dopo si consumano ID reali.
  try {
    const used = identifiers(pcs, state), dryIds = new Set<string>(), replacements = new Map<string, PC>(), notes: string[] = []
    let sequence = 0
    const dryId = () => { let id: string; do { id = `journey-echo-dry:${sequence++}` } while (used.has(id)); used.add(id); dryIds.add(id); return id }
    for (const id of groupIds) {
      const pc = pcs.find((p) => p.id === id)!, plan = request.plans[id]
      if (!object(plan) || !Array.isArray(plan.picks) || !object(plan.choices)) return { problem: t('{name}: piano di avanzamento non valido.', { name: pc.name }) }
      const choices = plan.choices
      if (typeof choices.newExperience !== 'string' || !Array.isArray(choices.traits) || !Array.isArray(choices.experiences) || !object(choices.cards) || !Array.isArray(choices.cards.ids) || choices.cards.ids.some((v) => typeof v !== 'string') || typeof choices.cards.defer !== 'boolean') return { problem: t('{name}: scegli le carte guadagnate o rinviale esplicitamente.', { name: pc.name }) }
      const traitPicks = plan.picks.filter((p) => p.id === 'traits').length
      const activeTraits = choices.traits.slice(0, traitPicks)
      if (activeTraits.length !== traitPicks || activeTraits.some((pair) => !Array.isArray(pair) || pair.length !== 2 || pair.some((t) => !['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge'].includes(t)))) return { problem: t('{name}: selezione dei tratti non valida.', { name: pc.name }) }
      if (choices.experiences.some((n) => !Number.isSafeInteger(n) || n < 0 || n >= pc.experiences.length + Number(isMilestone(pc.level + 1)))) return { problem: t('{name}: Esperienze selezionate non disponibili.', { name: pc.name }) }
      const capacity = effectiveLoadoutMax(pc)
      if (capacity.problem || loadoutCount(pc.domainCards) > capacity.max!) return { problem: `${pc.name}: ${capacity.problem ?? t('Dotazione oltre la capacità disponibile.')}` }
      const problems = levelUpProblems(pc, plan.picks, choices, library)
      if (problems.length) return { problem: `${pc.name}: ${problems.join(' ')}` }
      const result = applyLevelUp(pc, plan.picks, choices, library, dryId)
      const identity = coreIdentityPatch(pc, result.patch)
      if (identity.level !== pc.level + 1) return { problem: t('{name}: riconcilia l’identità prima dell’avanzamento.', { name: pc.name }) }
      replacements.set(id, { ...pc, ...identity, hpMarked: pc.hpMarked, stressMarked: pc.stressMarked })
      notes.push(t('{name}: livello {level}; {v}.', { name: pc.name, level: pc.level + 1, v: result.reminders.join('; ') }))
    }
    const allocated = new Map<string, string>()
    for (const id of dryIds) allocated.set(id, allocate(makeId, used))
    const echo = { id: allocate(makeId, used), name: request.name.trim(), sanctuary: request.sanctuary.trim() }
    const nextPcs = pcs.map((pc) => {
      const next = replacements.get(pc.id)
      return next ? { ...next, domainCards: next.domainCards.map((card) => allocated.has(card.id) ? { ...card, id: allocated.get(card.id)! } : card) } : pc
    })
    return { state: { echoes: [...state.echoes, echo] }, pcs: nextPcs, notes: [t('Eco dell’Anima: {name} · {sanctuary}.', { name: echo.name, sanctuary: echo.sanctuary }), ...notes] }
  } catch (error) { return { problem: error instanceof Error ? error.message : t('Avanzamento del gruppo non riuscito: nessuna modifica applicata.') } }
}
