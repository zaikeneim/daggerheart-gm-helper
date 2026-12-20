import type { Campaign, PC } from '../types.ts'
import { hopeMax } from '../store/core.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
import { pcsInPlay } from './party.ts'
import { t } from '../i18n/i18n.ts'

export const blessedBranchAvailable = (campaign: Campaign) => presetFor(campaign.frame?.id) === FRAME_PRESETS['the-age-of-umbra']
export const blessedBranchCandidates = (pcs: PC[], campaign: Campaign) => pcsInPlay(pcs, campaign).filter((pc) => !pc.dead)
export interface BlessedBranchRequest { pcIds: string[]; confirmed: boolean; place?: string }

/** L'accensione concede Speranza ai presenti; mantenere una fiamma accesa non è un nuovo innesco. */
export function lightBlessedBranch(pcs: PC[], campaign: Campaign, request: BlessedBranchRequest): { pcs?: PC[]; note?: string; problem?: string } {
  if (!blessedBranchAvailable(campaign)) return { problem: t('Il Ramo Benedetto richiede il modello L’Era di Umbra.') }
  if (request.confirmed !== true) return { problem: t('Conferma il possesso e l’effettiva accensione del Ramo Benedetto, non il mantenimento della fiamma.') }
  if (!Array.isArray(request.pcIds) || !request.pcIds.length || new Set(request.pcIds).size !== request.pcIds.length) return { problem: t('Seleziona almeno un PG presente, senza duplicati.') }
  const group = blessedBranchCandidates(pcs, campaign)
  for (const id of request.pcIds) {
    const matches = pcs.filter((pc) => pc.id === id), pc = matches[0]
    if (matches.length !== 1 || !group.some((p) => p.id === id)) return { problem: t('Un destinatario non è disponibile nel gruppo in gioco: verifica i presenti.') }
    const max = hopeMax(pc)
    if (!Number.isSafeInteger(pc.scars) || pc.scars < 0 || pc.scars > 6 || !Number.isSafeInteger(max) || max < 0 || !Number.isSafeInteger(pc.hope) || pc.hope < 0 || pc.hope > max) return { problem: t('{name}: correggi Speranza o Cicatrici prima dell’accensione.', { name: pc.name }) }
  }
  const lines: string[] = []
  const next = pcs.map((pc) => {
    if (!request.pcIds.includes(pc.id)) return pc
    const hope = Math.min(hopeMax(pc), pc.hope + 3)
    lines.push(t('{name} +{hope} Speranze ({hope2}/{hopeMax})', { name: pc.name, hope: hope - pc.hope, hope2: hope, hopeMax: hopeMax(pc) }))
    return { ...pc, hope }
  })
  const place = typeof request.place === 'string' ? request.place.trim().slice(0, 120) : ''
  return { pcs: next, note: t('Ramo Benedetto acceso{place}: {v}. Presenza e accensione confermate; protezione della fiamma e legna quotidiana da seguire nella narrazione.', { place: place ? ` · ${place}` : '', v: lines.join('; ') }) }
}
