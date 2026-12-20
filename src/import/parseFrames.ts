import type { CampaignFrame, FrameSectionKey } from '../types.ts'
import { cleanLine, slug, type PageText } from './parseStatBlocks.ts'
import { titleCaseName, UPPER, type BookLang } from './vocab.ts'

/**
 * Parser dei campaign frame (cap. 5). Ogni frame inizia con titolo, sottotitolo,
 * autori e "Complexity Rating" ("Livello di Complessità"), poi segue sezioni con titoli fissi.
 */

type Bucket = FrameSectionKey | 'toneFeel' | 'themes' | 'touchstones' | 'sessionZero'

interface FrameVocab {
  footer: RegExp
  complexity: RegExp
  designers: RegExp
  headings: Record<string, Bucket>
  /** Frasi di servizio all'inizio di alcune sezioni */
  boilerplate: RegExp
  /** Riquadri d'esempio che non fanno parte delle domande della sessione zero */
  example: RegExp
}

const VOCAB: Record<BookLang, FrameVocab> = {
  en: {
    // "189Daggerheart SRD" nel piè di pagina dell'SRD
    footer: /^\d+\s*(?:Chapter\s+\d+:|Daggerheart SRD$)/,
    // "COMPLEXITY RATING:" in maiuscolo nell'SRD
    complexity: /^Complexity Rating:\s*(.*)$/i,
    designers: /^(Designed by|By)\s+/,
    headings: {
      'THE PITCH': 'pitch',
      'TONE & FEEL': 'toneFeel',
      THEMES: 'themes',
      TOUCHSTONES: 'touchstones',
      OVERVIEW: 'overview',
      COMMUNITIES: 'communities',
      ANCESTRIES: 'ancestries',
      CLASSES: 'classes',
      'PLAYER PRINCIPLES': 'playerPrinciples',
      'GM PRINCIPLES': 'gmPrinciples',
      DISTINCTIONS: 'distinctions',
      'THE INCITING INCIDENT': 'incitingIncident',
      'CAMPAIGN MECHANICS': 'mechanics',
      'SESSION ZERO QUESTIONS': 'sessionZero',
    },
    boilerplate: /^(Read this section to your players|If your group decides to play this campaign|Ask any of these questions to your players)/,
    example: /^Example/,
  },
  it: {
    footer: /^\d*\s*Capitolo\s+\d+:/,
    complexity: /^Livello di Complessità:\s*(.*)$/,
    designers: /^(Progettato da|Ideato da|Di)\s+/,
    headings: {
      PRESENTAZIONE: 'pitch',
      'TONO E ATMOSFERA': 'toneFeel',
      TEMI: 'themes',
      ISPIRAZIONI: 'touchstones',
      PANORAMICA: 'overview',
      'LE COMUNITÀ': 'communities',
      COMUNITÀ: 'communities',
      ORIGINI: 'ancestries',
      CLASSI: 'classes',
      'PRINCIPI DEL GIOCATORE': 'playerPrinciples',
      'PRINCIPI DEL GM': 'gmPrinciples',
      'ELEMENTI DISTINTIVI': 'distinctions',
      'L’EVENTO SCATENANTE': 'incitingIncident',
      "L'EVENTO SCATENANTE": 'incitingIncident',
      'MECCANICHE DELLA CAMPAGNA': 'mechanics',
      'DOMANDE DELLA SESSIONE ZERO': 'sessionZero',
      'DOMANDE SULLA SESSIONE ZERO': 'sessionZero',
      'DOMANDE PER LA SESSIONE ZERO': 'sessionZero',
    },
    boilerplate:
      /^(Leggete questa sezione ai giocatori|Se il (vostro )?gruppo decide di giocare questa campagna|Ponete ai vostri giocatori|Tenete a mente le seguenti linee guida|Le seguenti meccaniche sono esclusive)/,
    example: /^Esempio/,
  },
}

const CAPS_RE = new RegExp(`^[${UPPER}0-9 &'’:,\\-–!?()]+$`)
const HAS_CAPS3 = new RegExp(`[${UPPER}]{3}`)
const STARTS_UPPER = new RegExp(`^[${UPPER}“"]`)
/**
 * Titolo in maiuscoletto letto male dal PDF ("CAsTlE HigH", "dARk HEART OF AndAlURiA" in Hope & Fear):
 * poche parole, lettere per lo più maiuscole, e almeno una maiuscola subito dopo una minuscola
 */
export function isSmallCapsTitle(line: string): boolean {
  if (line.length > 60 || line.split(' ').length > 7 || !/^[\p{L}’' -]+$/u.test(line)) return false
  const letters = line.replace(/[^\p{L}]/gu, '')
  const upper = letters.replace(/[^\p{Lu}]/gu, '').length
  return letters.length >= 6 && upper * 2 >= letters.length && /\p{Ll}\p{Lu}/u.test(line) && /\p{Lu}{2}/u.test(line)
}

/** Titolo breve con tutte le parole maiuscole e senza punteggiatura finale */
const TITLE_CASE_RE = new RegExp(`^[${UPPER}][\\p{L}’']*(?: [${UPPER}][\\p{L}’']*){0,4}$`, 'u')

const IT_TITLE_SMALL = new Set([
  'di', 'del', 'della', 'dello', 'delle', 'dei', 'degli', 'da', 'dal', 'dalla', 'e', 'ed', 'il', 'lo', 'la', 'i', 'gli',
  'le', 'un', 'uno', 'una', 'in', 'nel', 'nella', 'con', 'per', 'su', 'tra', 'fra', 'a', 'al', 'alla', 'alle', 'ai', 'o', 'non', 'come', 'che',
])

/**
 * Titolo di un principio su riga propria nel manuale italiano ("Trattate la Morte con Importanza"):
 * breve, senza punteggiatura finale, parole significative con l'iniziale maiuscola.
 */
function isItalianTitleLine(line: string): boolean {
  if (line.length > 70 || /[.,;:!?]$/.test(line) || !STARTS_UPPER.test(line)) return false
  const words = line.split(' ')
  if (words.length < 2) return false
  return words.every((w, i) => (i > 0 && IT_TITLE_SMALL.has(w)) || /^([a-z]+['’])?[A-ZÀ-Ý“"]/.test(w))
}

/** Seconda riga di un titolo andato a capo ("…Rovine della" / "Tecnologia") */
function isTitleContinuation(line: string | undefined): boolean {
  return !!line && line.split(' ').length <= 4 && (isItalianTitleLine(line) || /^[A-ZÀ-Ý][\p{L}’']+$/u.test(line))
}

/** Un titolo è seguito dal testo (eventualmente dopo la sua seconda riga), non da altre righe simili a titoli come in una tabella */
function startsTitledParagraph(lines: string[], i: number): boolean {
  const next = lines[i + 1]
  if (!next) return false
  if (!isItalianTitleLine(next)) return true
  return isTitleContinuation(next) && !!lines[i + 2] && !isItalianTitleLine(lines[i + 2])
}

/** Righe → testo con paragrafi; i titoli interni in maiuscolo diventano "## Titolo" (e i principi "### Titolo") */
function toText(lines: string[], lang: BookLang, titledLines = false): string {
  const out: string[] = []
  let para = ''
  const flush = () => {
    if (para) out.push(para)
    para = ''
  }
  for (const [i, line] of lines.entries()) {
    const smallCaps = isSmallCapsTitle(line)
    const isHeading = (CAPS_RE.test(line) && HAS_CAPS3.test(line) && !/[.]$/.test(line)) || smallCaps
    const lastOut = out[out.length - 1]
    if (isHeading) {
      flush()
      out.push(`## ${titleCaseName(smallCaps ? line.toUpperCase() : line, lang)}`)
    } else if (titledLines && !para && lastOut?.startsWith('### ') && isTitleContinuation(line)) {
      out[out.length - 1] = `${lastOut} ${line}`
    } else if (titledLines && (!para || /[.!?”"]$/.test(para)) && isItalianTitleLine(line) && startsTitledParagraph(lines, i)) {
      flush()
      out.push(`### ${line}`)
    } else if (line.startsWith('•')) {
      flush()
      para = line
    } else if (!para) {
      para = line
    } else if (/[.:!?”"]$/.test(para) && STARTS_UPPER.test(line)) {
      flush()
      para = line
    } else {
      para += ` ${line}`
    }
  }
  flush()
  // titoli consecutivi (nomi spezzati su più righe) uniti in uno
  const merged: string[] = []
  for (const p of out) {
    const prev = merged[merged.length - 1]
    if (prev?.startsWith('## ') && p.startsWith('## ') && /[&,]$/.test(prev)) merged[merged.length - 1] = `${prev} ${p.slice(3)}`
    else merged.push(p)
  }
  return merged.join('\n\n')
}

const TITLE_CONNECTORS = new Set(['the', 'of', 'and', 'a', 'an', 'in', 'to', 'your', 'with', 'for', 'on', 'at', 'as', 'is', 'be', 'by', 'or', 'from', 'into'])

/**
 * Principi: ogni paragrafo inizia con un titolo in grassetto ("Paint the World in Contrast
 * Subvert expectations…"). Il titolo finisce dove una parola maiuscola è seguita da una minuscola.
 */
export function splitPrincipleTitle(paragraph: string): { title: string; body: string } | null {
  const words = paragraph.split(' ')
  const isCap = (w: string) => /^[A-Z“"']/.test(w)
  const split = (i: number) => ({ title: words.slice(0, i).join(' '), body: words.slice(i).join(' ') })
  for (let i = 0; i < Math.min(words.length - 1, 12); i++) {
    const w = words[i]
    if (i > 0 && TITLE_CONNECTORS.has(w)) continue
    if (!isCap(w)) return null
    if (i < 2) continue
    // nei titoli articoli e preposizioni sono minuscoli: "The" maiuscolo apre la frase
    if (SENTENCE_STARTERS.has(w) && !TITLE_CONNECTORS.has(words[i - 1])) return split(i)
    // la prima parola significativa dopo w è minuscola: w apre la frase
    let j = i + 1
    while (j < words.length && TITLE_CONNECTORS.has(words[j])) j++
    if (j < words.length && /^[a-z0-9]/.test(words[j])) return split(i)
  }
  return null
}

const SENTENCE_STARTERS = new Set(['The', 'A', 'An', 'In', 'On', 'At', 'For', 'To', 'Of', 'As', 'While', 'Though', 'Although', 'When', 'If', 'Because'])

function titledParagraphs(text: string): string {
  return text
    .split('\n\n')
    .map((p) => {
      if (p.startsWith('## ') || p.startsWith('•')) return p
      const t = splitPrincipleTitle(p)
      return t ? `### ${t.title}\n\n${t.body}` : p
    })
    .join('\n\n')
}

function splitList(lines: string[]): string[] {
  return lines
    .join(' ')
    .split(/,\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Domande a elenco puntato; il testo che segue l'ultima domanda (riquadri impaginati dopo) viene restituito a parte */
export function splitQuestions(lines: string[], example: RegExp = VOCAB.en.example): { questions: string[]; rest: string[] } {
  const questions: string[] = []
  const lastBullet = lines.reduce((acc, l, i) => (l.startsWith('•') ? i : acc), -1)
  // SRD: domande senza punti elenco, una dopo l'altra fino al punto interrogativo
  if (lastBullet < 0) {
    // inizio della domanda in corso: se non si chiude, quelle righe tornano nel resto
    let from = 0
    let i = 0
    for (; i < lines.length; i++) {
      if (i === from && (example.test(lines[i]) || !/^[A-Z“"]/.test(lines[i]))) break
      if (/\?$/.test(lines[i])) {
        questions.push(lines.slice(from, i + 1).join(' '))
        from = i + 1
      }
    }
    return { questions, rest: lines.slice(from) }
  }
  let i = 0
  for (; i < lines.length; i++) {
    const line = lines[i]
    if (line.startsWith('•')) {
      questions.push(line.replace(/^•\s*/, ''))
      continue
    }
    const last = questions[questions.length - 1]
    if (last === undefined) continue
    // tra un punto elenco e l'altro è sempre continuazione; dopo l'ultimo, finché la domanda
    // non si chiude (o prosegue con un'altra breve domanda)
    const open = !/[?.]$/.test(last) || (/\?$/.test(line) && line.length < 70 && !example.test(line))
    if (i < lastBullet || open) {
      questions[questions.length - 1] = `${last} ${line}`
      continue
    }
    break
  }
  return { questions, rest: lines.slice(i) }
}

export function parseFrames(pages: PageText[], lang: BookLang = 'en'): CampaignFrame[] {
  const v = VOCAB[lang]
  const lines: string[] = []
  for (const p of pages) {
    for (const raw of p.text.split(/\r?\n/)) {
      const line = cleanLine(raw)
      if (line && !v.footer.test(line)) lines.push(line)
    }
  }

  // inizio di ogni frame: riga della complessità, titolo in maiuscolo poche righe sopra
  // (fino a 9: sottotitolo e autori possono andare a capo più volte, come in Hope & Fear)
  // from: prima riga del frame (il titolo ripetuto in testa alla pagina appartiene a lui, non al frame prima)
  const starts: { title: number; titleEnd: number; complexity: number; from: number }[] = []
  const complexityLines = lines.flatMap((line, i) => (v.complexity.test(line) ? [i] : []))
  const findTitle = (i: number, re: (l: string) => boolean) => {
    for (let j = i - 1; j >= Math.max(0, i - 9); j--) if (re(lines[j])) return j
    return -1
  }
  const push = (j: number, i: number) => {
    const titleEnd = j
    while (j > Math.max(0, i - 9) && CAPS_RE.test(lines[j - 1]) && /\b(?:DI|DEL|DELLA|DELLE|DEI|DEGLI|VERSO|IL|LO|LA|LE|GLI|OF|THE|AND)$/.test(lines[j - 1]) && lines[j - 1] !== lines[j] && lines[j - 1].length + lines[j].length < 100) j--
    let from = j
    while (from > 0 && lines[from - 1] === lines[j]) from--
    starts.push({ title: j, titleEnd, complexity: i, from })
  }
  for (const i of complexityLines) {
    const j = findTitle(i, (l) => (CAPS_RE.test(l) && HAS_CAPS3.test(l)) || isSmallCapsTitle(l))
    if (j >= 0) push(j, i)
  }
  // SRD: nessun titolo in maiuscolo, il frame si chiama "The Witherwild" (sopra sottotitolo e autori)
  if (starts.length === 0) {
    for (const i of complexityLines) {
      const j = findTitle(i, (l) => TITLE_CASE_RE.test(l))
      if (j >= 0) push(j, i)
    }
  }

  const frames = starts.map((s, k) => {
    const end = k + 1 < starts.length ? starts[k + 1].from : lines.length
    const titleCaps = lines.slice(s.title, s.titleEnd + 1).join(' ')
    const name = titleCaseName(isSmallCapsTitle(titleCaps) ? titleCaps.toUpperCase() : titleCaps, lang)
    const header = lines.slice(s.titleEnd + 1, s.complexity)
    const designerIdx = header.findIndex((l) => v.designers.test(l))
    const tagline = (designerIdx >= 0 ? header.slice(0, designerIdx) : header).join(' ')
    const designers = designerIdx >= 0 ? header.slice(designerIdx).join(' ').replace(v.designers, '') : ''
    const complexity = (lines[s.complexity].match(v.complexity)?.[1].match(/•/g) ?? []).length

    const buckets: Record<string, string[]> = {}
    let current: string | null = null
    let skippingBoilerplate = false
    for (const line of lines.slice(s.complexity + 1, end)) {
      if (line === titleCaps) continue // intestazione corrente della pagina
      // anche in maiuscoletto letto male ("sEssiOn ZERO QUEsTiOns")
      const key = v.headings[line] ?? (isSmallCapsTitle(line) ? v.headings[line.toUpperCase()] : undefined)
      if (key) {
        current = key
        buckets[current] ??= []
        continue
      }
      if (!current) continue
      // frase di servizio a inizio sezione, anche se va a capo
      if (buckets[current].length === 0 && (skippingBoilerplate || v.boilerplate.test(line))) {
        skippingBoilerplate = !/[.]$/.test(line)
        continue
      }
      buckets[current].push(line)
    }

    const { questions, rest } = splitQuestions(buckets.sessionZero ?? [], v.example)
    const sections: CampaignFrame['sections'] = {}
    const keys: FrameSectionKey[] = ['pitch', 'overview', 'communities', 'ancestries', 'classes', 'playerPrinciples', 'gmPrinciples', 'distinctions', 'incitingIncident', 'mechanics']
    for (const key of keys) {
      const content = key === 'mechanics' ? [...(buckets.mechanics ?? []), ...rest] : buckets[key]
      if (!content?.length) continue
      const principles = key === 'playerPrinciples' || key === 'gmPrinciples'
      // nel manuale italiano i titoli dei principi stanno su una riga propria
      if (principles && lang === 'it') sections[key] = toText(content, lang, true)
      else if (principles) sections[key] = titledParagraphs(toText(content, lang))
      else sections[key] = toText(content, lang)
    }

    return {
      id: `imp-frame-${slug(name)}`,
      name,
      tagline,
      designers,
      complexity,
      toneFeel: splitList(buckets.toneFeel ?? []),
      themes: splitList(buckets.themes ?? []),
      touchstones: splitList(buckets.touchstones ?? []),
      sections,
      sessionZeroQuestions: questions,
      source: 'import' as const,
    }
  })
  // Hope & Fear presenta i frame in una pagina introduttiva prima di quelli completi: resta il più completo
  const size = (f: CampaignFrame) => JSON.stringify(f).length
  return frames.filter((f) => Object.keys(f.sections).length > 0 && !frames.some((o) => o !== f && o.id === f.id && (size(o) > size(f) || (size(o) === size(f) && frames.indexOf(o) < frames.indexOf(f)))))
}
