import { parseEquipment } from './parseCompendium.ts'
import { cleanLine, slug, type PageText } from './parseStatBlocks.ts'
import type { BookLang } from './vocab.ts'
import type { Armor, Weapon } from '../types.ts'

/** Tabelle locali ai modelli core italiani: nessun nome o testo preinserito. */
export function parseFrameEquipment(pages: PageText[], lang: BookLang): { weapons: Weapon[]; armors: Armor[] } {
  if (lang !== 'it') return { weapons: [], armors: [] }
  const weapons: Weapon[] = [], armors: Armor[] = []
  for (const page of pages) {
    const lines = page.text.split(/\r?\n/).map(cleanLine).filter(Boolean)
    const frame = lines.map((line) => /Capitolo\s+5:\s*(.+?)(?:\s+\d+)?$/i.exec(line)?.[1]).find(Boolean)
    if (!frame) continue
    let body: string[] | null = null
    const flush = () => {
      if (!body) return
      const parsed = parseEquipment([{ page: page.page, text: body.join('\n') }], 'it')
      for (const w of parsed.weapons) weapons.push({ ...w, id: `imp-wpn-frame-${slug(frame)}-${w.category}-${w.tier}-${slug(w.name)}`, frame })
      for (const a of parsed.armors) armors.push({ ...a, id: `imp-armor-frame-${slug(frame)}-${a.tier}-${slug(a.name)}`, frame })
      body = null
    }
    for (const line of lines) {
      const start = /^(Armi Primarie(?: Fisiche| Magiche)?|Armi Secondarie|Armature)$/i.exec(line)
      if (start) { flush(); body = [start[1].toLowerCase().startsWith('armi primarie') ? 'Tabelle delle Armi Primarie' : start[1].toLowerCase() === 'armi secondarie' ? 'Tabelle delle Armi Secondarie' : 'Tabelle delle Armature', 'RANGO 1']; continue }
      if (!body) continue
      if (/Capitolo\s+\d+:/i.test(line) || (/^[A-ZÀ-Ù][A-ZÀ-Ù ’'!?]+$/.test(line) && !/^NOME\b/.test(line) && line.length > 15)) { flush(); continue }
      body.push(line.replace(/TRAT TO/g, 'TRATTO'))
    }
    flush()
  }
  return { weapons, armors }
}
