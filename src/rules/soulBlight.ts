import type { AdversaryTemplate, Campaign, Combat, PC } from '../types.ts'
import { makeInstance } from '../store/core.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
import { nameKey } from './compendiumMatch.ts'
import { t } from '../i18n/i18n.ts'

export const soulBlightAvailable = (campaign: Campaign) => presetFor(campaign.frame?.id) === FRAME_PRESETS['the-age-of-umbra']
export const SOUL_BLIGHT_FORMS = {
  shambling: { name: t('Zombi Traballante'), cost: 1, aliases: ['zombi traballante', 'zombie traballante', 'shambling zombie'] },
  hulking: { name: t('Zombi Corpulento'), cost: 2, aliases: ['zombi corpulento', 'zombie corpulento', 'hulking zombie'] },
} as const
export type SoulBlightForm = keyof typeof SOUL_BLIGHT_FORMS
export const soulBlightTemplates = (library: AdversaryTemplate[], form: SoulBlightForm) => library.filter((t) => (SOUL_BLIGHT_FORMS[form]?.aliases as readonly string[] | undefined)?.includes(nameKey(t.name)))
export interface SoulBlightRequest {
  source: { kind: 'pc'; id: string } | { kind: 'npc'; name: string }
  form: SoulBlightForm
  templateId: string
  confirmed: boolean
}

/** Un nuovo avversario conserva il profilo scelto; il PG morto non torna giocabile. */
export function resolveSoulBlight(state: { campaign: Campaign; pcs: PC[]; combat: Combat | null; fear: number; adversaries: AdversaryTemplate[] }, request: SoulBlightRequest): { combat?: Combat; fear?: number; note?: string; problem?: string } {
  if (!soulBlightAvailable(state.campaign)) return { problem: t('La Piaga dell’Anima richiede il modello L’Era di Umbra.') }
  if (!state.combat) return { problem: t('Avvia uno scontro prima di risolvere la Piaga dell’Anima.') }
  if (request.confirmed !== true) return { problem: t('Conferma una morte appena avvenuta e non ancora risolta con la Piaga.') }
  const form = SOUL_BLIGHT_FORMS[request.form]
  if (!form || !Number.isSafeInteger(state.fear) || state.fear < form.cost || state.fear > 12) return { problem: t('Paura insufficiente o non valida per la forma scelta.') }
  let name = ''
  const source = request.source
  if (source.kind === 'pc') {
    const matches = state.pcs.filter((p) => p.id === source.id)
    if (matches.length !== 1 || !matches[0].dead) return { problem: t('Seleziona un PG segnato come morto, non soltanto incosciente.') }
    name = matches[0].name
  } else if (source.kind === 'npc') name = source.name.trim().slice(0, 120)
  if (!name.trim()) return { problem: t('Indica la vittima della Piaga dell’Anima.') }
  const matches = state.adversaries.filter((t) => t.id === request.templateId)
  if (matches.length !== 1 || !soulBlightTemplates(matches, request.form).length) return { problem: t('Scegli un profilo {name} dal bestiario. Importalo prima se manca.', { name: form.name }) }
  const instance = makeInstance(matches[0], `${name} · ${form.name}`)
  instance.notes = t('Piaga dell’Anima: cerca di uccidere coloro a cui teneva. Dopo la distruzione, l’anima si unisce all’Umbra; eventuali ricomparse restano narrative.')
  return {
    combat: { ...state.combat, adversaries: [...state.combat.adversaries, instance] },
    fear: state.fear - form.cost,
    note: t('Piaga dell’Anima: {name} risorge come {name2}; spese {cost} Paure. Avversario aggiunto a {name3}. Morte immediata e innesco non ancora risolto confermati; la scheda della vittima resta invariata.', { name, name2: form.name, cost: form.cost, name3: state.combat.name }),
  }
}
