import type { CampaignLocation, MapPin } from '../types.ts'
import { nameKey } from './compendiumMatch.ts'
import { blocksText, parseLocationMarkdown, type LocationDoc } from './locations.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Luoghi sulla mappa della campagna, collegati per nome: il luogo stesso, i suoi punti di
 * riferimento e i suoi insediamenti possono avere un segnaposto. Nessun campo nuovo nei dati:
 * un segnaposto con lo stesso nome è collegato.
 */

export interface MappablePlace {
  name: string
  /** Breve nota per il segnaposto (resta al GM: lo schermo giocatori mostra solo il nome) */
  note: string
  /** Sezione del luogo da cui viene («Punti di riferimento», «Insediamenti») o vuota per il luogo stesso */
  section: string
}

const shortNote = (text: string, where: string) => {
  const first = text.split('\n\n')[0]?.trim() ?? ''
  const clipped = first.length > 180 ? `${first.slice(0, 177).trimEnd()}…` : first
  return [clipped, t('Luogo: {where}', { where })].filter(Boolean).join(' — ')
}

export function mappablePlaces(doc: LocationDoc, fallbackName = ''): MappablePlace[] {
  const name = doc.name || fallbackName
  const out: MappablePlace[] = [{ name, note: shortNote(blocksText(doc.blocks), name), section: '' }]
  for (const s of doc.sections.filter((x) => x.kind === 'landmarks' || x.kind === 'settlements')) {
    for (const e of s.entries) out.push({ name: e.title, note: shortNote(blocksText(e.blocks), name), section: s.title })
  }
  return out.filter((p) => p.name.trim())
}

export function pinNamed(name: string, pins: MapPin[]): MapPin | undefined {
  const key = nameKey(name)
  return pins.find((p) => nameKey(p.label) === key)
}

/** Il luogo della campagna a cui appartiene un segnaposto, se il nome coincide */
export function locationOfPin(pin: MapPin, locations: CampaignLocation[]): CampaignLocation | undefined {
  const key = nameKey(pin.label)
  return locations.find((l) => {
    const places = mappablePlaces(parseLocationMarkdown(l.markdown), l.name)
    return places.some((p) => nameKey(p.name) === key)
  })
}
