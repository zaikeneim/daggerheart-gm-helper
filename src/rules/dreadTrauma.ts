import type { PC } from '../types.ts'
import { isBeastbound, upgradeCount } from './companion.ts'
import { activeDomainMechanic } from './domainMechanics.ts'
import { LAST_HP_MARKER } from './sessionLog.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

const useId = 'dread:shared-trauma:use'

export interface DreadTraumaRequest {
  actorId: string
  cardId: string
  donorId: string
  recipientId: string
  hp: number
  confirmed: boolean
}
export interface DreadTraumaReport { donorLabel: string; recipientLabel: string; hp: number; lastHp: boolean }

function dreadTraumaResourceProblem(pc: PC): string | null {
  if (pc.resources !== undefined && !Array.isArray(pc.resources)) return t('Riserva di Trauma Condiviso non valida: verifica la scheda.')
  const matches = (pc.resources ?? []).filter((r) => r?.id === useId)
  if (!matches.length) return (pc.resources?.length ?? 0) >= 100 ? t('Trauma Condiviso richiede una risorsa dedicata: raggiunto il limite tecnico di 100 risorse. Nessun PF o utilizzo applicato.') : null
  const use = matches[0]
  if (matches.length !== 1 || use.max !== 1 || !Number.isSafeInteger(use.current) || use.current < 0 || use.current > 1 || use.refresh !== 'rest') return t('Riserva di Trauma Condiviso non valida: verifica la scheda.')
  return null
}

/** La riserva appartiene al possessore: una copia o un nuovo opt-in non concedono un altro uso. */
export function dreadTraumaUseProblem(pc: PC): string | null {
  const problem = dreadTraumaResourceProblem(pc)
  if (problem) return problem
  return pc.resources?.find((r) => r?.id === useId)?.current === 0 ? t('Trauma Condiviso già utilizzato: si ricarica al prossimo riposo.') : null
}

/** L’adozione degli automatismi conserva un uso generico già speso senza ricaricare la carta. */
export function preserveDreadTraumaUse(pc: PC, spent: boolean): { pc?: PC; problem?: string } {
  if (spent !== true) return { pc }
  const problem = dreadTraumaResourceProblem(pc)
  if (problem) return { problem }
  const previousResources = pc.resources ?? []
  if (previousResources.some((r) => r?.id === useId && r.current === 0)) return { pc }
  const resources = previousResources.some((r) => r?.id === useId)
    ? previousResources.map((r) => r?.id === useId ? { ...r, current: 0 } : r)
    : [...previousResources, { id: useId, name: t('Trauma Condiviso'), source: 'Carta dominio', max: 1, current: 0, refresh: 'rest' as const }]
  return { pc: { ...pc, resources } }
}

/** Anche una riserva corrotta blocca il comando; non deve apparire come un utilizzo disponibile. */
export const dreadTraumaUsed = (pc: PC): boolean => dreadTraumaUseProblem(pc) !== null

const validHp = (pc: PC) => Number.isSafeInteger(pc.hpMax) && pc.hpMax > 0 && Number.isSafeInteger(pc.hpMarked) && pc.hpMarked >= 0 && pc.hpMarked <= pc.hpMax

/** Trasferimento diretto di PF: nessuna soglia, armatura, tiro o scrittura parziale. */
export function resolveDreadTrauma(pcs: PC[], party: PC[], request: DreadTraumaRequest, makeBondId: () => string): { pcs?: PC[]; report?: DreadTraumaReport; note?: string; problem?: string } {
  const find = (id: string) => {
    const matches = pcs.filter((p) => p.id === id)
    return id && matches.length === 1 && party.some((p) => p.id === id) ? matches[0] : undefined
  }
  const owner = find(request.actorId), donor = find(request.donorId), recipient = find(request.recipientId)
  if (!owner || !validHp(owner) || owner.dead || owner.unconscious || owner.hpMarked >= owner.hpMax) return { problem: t('Serve un possessore di Trauma Condiviso nel gruppo e in grado di agire.') }
  const blocked = cursedActionProblem(owner)
  if (blocked) return { problem: blocked }
  const selected = owner.domainCards.filter((d) => d.id === request.cardId)
  if (!request.cardId || selected.length !== 1 || !activeDomainMechanic({ domainCards: selected }, 'dread-shared-trauma')) return { problem: t('La carta scelta deve avere Trauma Condiviso attivo in dotazione.') }
  if (request.confirmed !== true) return { problem: t('Conferma il consenso di entrambe le creature e la loro distanza di Mischia dal possessore.') }
  if (!donor || !recipient || donor.id === recipient.id || donor.dead || recipient.dead || !validHp(donor) || !validHp(recipient)) return { problem: t('Scegli due PG distinti del gruppo, vivi e con tracce PF valide.') }
  if (!Number.isSafeInteger(request.hp) || request.hp < 1 || request.hp > donor.hpMax - donor.hpMarked || request.hp > recipient.hpMarked) return { problem: t('Scegli PF interi positivi entro le caselle libere del donatore e quelle segnate del destinatario.') }
  const problem = dreadTraumaUseProblem(owner)
  if (problem) return { problem }
  const preserved = preserveDreadTraumaUse(owner, true)
  if (!preserved.pc) return { problem: preserved.problem }

  const lastHp = donor.hpMarked + request.hp === donor.hpMax
  const notes: string[] = []
  let nextDonor: PC = { ...donor, hpMarked: donor.hpMarked + request.hp }
  if (lastHp) {
    notes.push(t('{LAST_HP_MARKER}: mossa finale!', { LAST_HP_MARKER }))
    if (donor.beastform) {
      nextDonor = { ...nextDonor, beastform: null }
      notes.push(t('esce dalla Forma Bestiale ({name})', { name: donor.beastform.name }))
    }
    if (isBeastbound(donor) && donor.companion && upgradeCount(donor.companion, 'bonded')) {
      nextDonor = { ...nextDonor, classState: { ...donor.classState, companionBond: { id: makeBondId(), used: false } } }
      notes.push(t('Legame del compagno disponibile prima della mossa di morte'))
    }
  }
  const nextRecipient = { ...recipient, hpMarked: recipient.hpMarked - request.hp, ...(recipient.unconscious ? { unconscious: false } : {}) }
  const resources = preserved.pc.resources
  return {
    pcs: pcs.map((p) => {
      const next = p.id === donor.id ? nextDonor : p.id === recipient.id ? nextRecipient : p
      return p.id === owner.id ? { ...next, resources } : next
    }),
    report: { donorLabel: donor.name, recipientLabel: recipient.name, hp: request.hp, lastHp },
    note: t('{name}: Trauma Condiviso, {name2} segna {hp} PF e {name3} recupera {hp2} PF; utilizzo per riposo speso{v}', { name: owner.name, name2: donor.name, hp: request.hp, name3: recipient.name, hp2: request.hp, v: notes.length ? ` — ${notes.join('; ')}` : '' }),
  }
}
