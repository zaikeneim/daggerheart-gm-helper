import type { PC } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { pcStats } from './equipment.ts'
import { hfUseAvailable, spendHfCosts, spendHfUse } from './hopeFearCosts.ts'
import { hfPoolPatch, hfPoolValue } from './hopeFearPools.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export interface TalismanRequest { mode: 'create' | 'assign'; bearerId: string; hope?: number; confirmed: boolean }
/** Oggetto e portatore confermati dal GM; nessuna azione o distanza viene simulata. */
export function createOrAssignTalisman(pcs: PC[], ownerId: string, request: TalismanRequest): { pcs?: PC[]; note?: string; problem?: string } {
  const fail = (problem: string) => ({ problem })
  const owner = pcs.find((p) => p.id === ownerId), bearer = pcs.find((p) => p.id === request.bearerId)
  if (!owner || subclassOf(owner, 'witch') !== 'Strega Liminale') return fail(t('Serve la Base della Strega Liminale, anche dalla multiclasse.'))
  if (!request.confirmed || !bearer || bearer.dead) return fail(t('Conferma l’oggetto e scegli un portatore vivo presente fra i PG.'))
  let next = owner
  if (request.mode === 'create') {
    const blocked = cursedActionProblem(owner)
    if (blocked) return fail(blocked)
    if (owner.dead || owner.unconscious || owner.hpMarked >= owner.hpMax) return fail(t('La Strega non è in grado di creare il talismano.'))
    if (!hfUseAvailable(owner, 'talisman') || hfPoolValue(owner, 'talisman') > 0) return fail(t('Un talismano è già presente o la creazione è esaurita: attendi il riposo del proprietario.'))
    const amount = request.hope ?? 0
    if (!Number.isSafeInteger(amount) || amount < 1) return fail(t('Scegli un numero positivo e intero di Speranze.'))
    const paid = spendHfCosts(owner, { hope: amount }, pcStats(owner).armorScore)
    if (!paid.pc) return fail(paid.problem!)
    next = { ...paid.pc, hf: { ...paid.pc.hf, ...hfPoolPatch(paid.pc, 'talisman', amount), talismanBearerId: bearer.id } }
  } else {
    if (hfPoolValue(owner, 'talisman') < 1) return fail(t('Non ci sono gettoni di un talismano esistente da affidare.'))
    next = { ...owner, hf: { ...owner.hf, talismanBearerId: bearer.id } }
  }
  next = spendHfUse(next, 'talisman', t('Talismano Incantato · creazione'), 'rest')
  return { pcs: pcs.map((p) => p.id === owner.id ? next : p), note: t('{name}: Talismano Incantato a {name2}, {hfPoolValue} gettoni{mode}', { name: owner.name, name2: bearer.name, hfPoolValue: hfPoolValue(next, 'talisman'), mode: request.mode === 'create' ? t(' · −{hope} Speranze, 1/riposo', { hope: request.hope }) : t(' · consegna GM di un oggetto già risolto, nessun nuovo gettone o costo di Speranza') }) }
}
