import { isAudioFile } from '../audio/atmosphere.ts'
import { looksLikeDiary } from './diaryImport.ts'
import { sceneCount } from '../rules/adventure.ts'
import { looksLikeLocation } from '../rules/locations.ts'
import { looksLikeCampaign } from './campaignBundle.ts'
import { documentMarkdown } from './documentText.ts'
import { isSheetFile } from '../rules/pcSheet.ts'
import { detectBackupKind } from '../storage/fullBackup.ts'
import { structureAdventure } from './adventure/structure.ts'
import { blocksFromFile, sheetsInBlocks } from './pcDocuments.ts'
import type { ImportKind } from './importKinds.ts'
import { FOOTER_RE } from './printedCards.ts'
import { isCharacterDocument } from './characterDocument.ts'

/**
 * Import unico: dal file scelto o trascinato alla destinazione giusta. Se il riconoscimento
 * è sicuro si apre subito; altrimenti si propone una scelta breve, la più probabile per prima.
 */

export type { ImportKind } from './importKinds.ts'

export type Detection = { kind: ImportKind; sure: true } | { sure: false; options: ImportKind[] } | { unknown: string }

export type FileFamily = 'json' | 'pdf' | 'document' | 'image' | 'audio' | 'other'

const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'bmp', 'svg'])
const DOCUMENT_EXT = new Set(['md', 'markdown', 'txt', 'docx', 'doc'])

export function familyOf(name: string, type = ''): FileFamily {
  const ext = name.toLowerCase().split('.').pop() ?? ''
  if (ext === 'json' || type === 'application/json') return 'json'
  if (ext === 'pdf' || type === 'application/pdf') return 'pdf'
  if (DOCUMENT_EXT.has(ext)) return 'document'
  if (IMAGE_EXT.has(ext) || type.startsWith('image/')) return 'image'
  if (isAudioFile(name, type)) return 'audio'
  return 'other'
}

const sure = (kind: ImportKind): Detection => ({ kind, sure: true })
const ask = (...options: ImportKind[]): Detection => ({ sure: false, options })

/** JSON già letto: scheda o backup */
export function detectJson(raw: unknown): Detection {
  if (isSheetFile(raw)) return sure('pcs')
  // da un backup si può ripristinare tutto o prendere solo i personaggi
  if (detectBackupKind(raw) !== 'unknown') return ask('backup', 'pcs')
  return { unknown: 'Il file JSON non è una scheda o un backup. Il diario delle sessioni si importa da Word, PDF o testo.' }
}

/** Segnalibri che hanno solo il manuale e i supplementi (edizione italiana e inglese) */
const MANUAL_OUTLINE = [
  /^(?:Adversary Stat Blocks|Tier 1 Adversaries|Blocchi Statistiche degli Avversari)$/i,
  /^(?:Primary Weapon Tables|Tabelle delle Armi Primarie)$/i,
  /^(?:Domain Card Reference|Carte Dominio)$/,
  /^(?:Chapter \w+: Campaign Frames|Campaign Frame Breakdown|CAPITOLO CINQUE\b)/i,
]

/** PDF: dai segnalibri, dal testo delle prime pagine e dal nome del file */
export function detectPdf(info: { fileName: string; outline: string[]; sample: string }): Detection {
  if (info.outline.some((t) => MANUAL_OUTLINE.some((re) => re.test(t.trim())))) return sure('rulebook')
  if (FOOTER_RE.test(info.sample)) return sure('printed-cards')
  // classi homebrew con l'impaginazione ufficiale: carte sottoclasse col tratto da incantatore
  if (/(?:SPELLCAST\s+TRAIT|TRATTO\s+DA\s+INCANTATORE)\s*:/i.test(info.sample) && /\b(?:Foundation|Specialization|Mastery|Privilegio\s+base|Specializzazione|Maestria)\b/i.test(info.sample)) return sure('homebrew')
  // schede ufficiali compilate (pregenerati): il modulo del personaggio
  if (/(?:DAMAGE\s*&\s*HEALTH|DANNO\s+E\s+SALUTE)/i.test(info.sample) && /(?:active\s+weapons|armi\s+equipaggiate)/i.test(info.sample) && /(?:class\s+feature|privilegi\s+di\s+classe)/i.test(info.sample)) {
    // la scheda vuota di una classe nuova, con le sue carte dominio: può essere un PDF homebrew
    return /\b(?:[A-Z]+\s+DOMAIN|DOMINIO\s+(?:DI\s+|DEL\w*\s+)?[A-Z]+)\b/.test(info.sample) ? ask('homebrew', 'pcs') : sure('pcs')
  }
  if (/(?:nome(?: del personaggio)?|(?:character )?name):/i.test(info.sample) && /(?:classe|class):/i.test(info.sample)
    && (info.sample.match(/(?:agilità|agility|forza|strength|astuzia|finesse|istinto|instinct|presenza|presence|conoscenza|knowledge):\s*[+−-]?\d+/gi)?.length ?? 0) >= 3) return sure('pcs')
  const name = info.fileName.toLowerCase()
  if (/carte\s*stampabili|printable\s*cards/.test(name)) return ask('printed-cards', 'homebrew', 'rulebook', 'adventure')
  if (/manuale|rulebook|core\s*set|hope\s*(?:&|and|e)\s*fear|supplement/.test(name)) return ask('rulebook', 'adventure', 'printed-cards', 'homebrew')
  if (/homebrew|void|playtest/.test(name)) return ask('homebrew', 'pcs', 'adventure')
  if (/scheda|schede|sheet|personagg|pregen/.test(name)) return ask('pcs', 'adventure', 'homebrew')
  return ask('adventure', 'pcs', 'rulebook', 'printed-cards', 'homebrew')
}

/** Markdown o Word: luogo se ne ha le sezioni, avventura se ci sono scene, schede se ci sono solo tabelle «Campo | Valore» */
export function detectDocument(info: { scenes: number; sheets: number; location?: boolean }): Detection {
  if (info.location) return sure('location')
  if (info.scenes > 0) return sure('adventure')
  if (info.sheets > 0) return sure('pcs')
  return ask('adventure', 'pcs')
}

export function detectImage(): Detection {
  return ask('map', 'handout')
}

/** Un backup completo con mappe e immagini può essere grande; oltre questo è sospetto */
const MAX_JSON_BYTES = 250 * 1024 * 1024

/** Legge quanto basta del file per sceglierne la destinazione */
export async function detectFile(file: File): Promise<Detection> {
  const family = familyOf(file.name, file.type)
  if (family === 'image') return detectImage()
  if (family === 'audio') return sure('audio')
  if (family === 'json') {
    if (file.size > MAX_JSON_BYTES) return { unknown: 'Il file JSON è troppo grande per essere una scheda o un backup.' }
    let raw: unknown
    try {
      raw = JSON.parse(await file.text())
    } catch {
      return { unknown: 'Il file JSON è danneggiato o incompleto.' }
    }
    return detectJson(raw)
  }
  if (family === 'pdf') {
    const { pdfSignature } = await import('./adventure/pdf.ts')
    const signature = await pdfSignature(new Uint8Array(await file.arrayBuffer()))
    const found = detectPdf({ fileName: file.name, outline: signature.outline, sample: signature.sample })
    // un PDF scritto dal GM può essere anche una campagna intera o un luogo
    return 'options' in found ? ask(...found.options, 'characters', 'campaign', 'location', 'diary') : found
  }
  if (family === 'document') {
    if (file.name.toLowerCase().endsWith('.doc')) return { unknown: 'Il vecchio formato .doc non è supportato: salva il documento come .docx.' }
    const isText = /\.(txt|md|markdown)$/i.test(file.name)
    const markdown = await documentMarkdown(file)
    // campagna intera prima di luogo e avventura: ne contiene le stesse sezioni
    if (looksLikeCampaign(markdown)) return sure('campaign')
    if (looksLikeLocation(markdown)) return detectDocument({ scenes: 0, sheets: 0, location: true })
    const blocks = await blocksFromFile(file)
    const draft = structureAdventure(blocks, { fileName: file.name, kind: 'markdown' })
    const scenes = sceneCount(draft.adventure)
    const sheets = sheetsInBlocks(blocks).length
    if (sheets === 0 && isCharacterDocument(blocks, draft)) return sure('characters')
    const found = detectDocument({ scenes, sheets })
    // diario delle sessioni: titoli «Sessione N» che dividono il documento. È certo solo senza la struttura di
    // un'avventura sotto le sessioni; con schede di avversari o scene numerate il documento resta un'avventura
    if (sheets === 0 && looksLikeDiary(markdown)) {
      const statBlocks = draft.adversaries.length + draft.environments.length
      const numberedScenes = draft.adventure.parts.some((p) => p.scenes.some((s) => /^(?:scena|scene)\b/i.test(s.title)))
      if (scenes === 0 && statBlocks === 0) return sure('diary')
      if (statBlocks === 0 && !numberedScenes) return ask('diary', 'adventure')
    }
    // un .txt senza scene né schede è con ogni probabilità un diario o degli appunti di sessione
    if ('options' in found && isText) return ask('diary', ...found.options)
    // un Word senza scene né schede: anche luogo, campagna o diario
    if ('options' in found) return ask(...found.options, 'location', 'campaign', 'diary')
    return found
  }
  return { unknown: 'Formato non riconosciuto: si importano schede e backup (.json), PDF, documenti Markdown o Word e immagini.' }
}
