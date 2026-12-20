/**
 * Origine e comunità del personaggio (manuale base, cap. 1; Homebrew Kit per quelle personalizzate).
 * Origine mista: scelta predefinita con il primo privilegio (superiore) da un'origine e il secondo (inferiore) da un'altra;
 * la scelta libera registra separatamente l'indice di ciascun privilegio nella carta di provenienza,
 * sempre due in tutto anche se il retaggio ne comprende di più. Comunità: una sola principale dà il
 * privilegio, le altre restano nella storia.
 */
import type { PrintedCard } from '../import/printedCards.ts'
import type { AncestryMode, CommunityBasis, DomainCard, HeritageFeature, PC, PcAncestry, PcCommunity, PcExpansion, PcHeritage } from '../types.ts'
import { canonicalHopeFearName } from './hopeFearNames.ts'
import { t } from '../i18n/i18n.ts'

export function emptyFeature(source = ''): HeritageFeature {
  return { name: '', text: '', source }
}

export const ANCESTRY_MODES: { mode: AncestryMode; label: string; hint: string }[] = [
  { mode: 'standard', label: t('Origine'), hint: t('Una sola origine con entrambi i suoi privilegi.') },
  { mode: 'mixed', label: t('Origine mista'), hint: t('Due o più origini nel retaggio: scegli due privilegi diversi, anche entrambi superiori o entrambi inferiori.') },
  { mode: 'custom', label: t('Personalizzata'), hint: t('Origine creata col GM: nome, aspetto e due privilegi nuovi.') },
]

export const COMMUNITY_BASES: { basis: CommunityBasis; label: string }[] = [
  { basis: 'place', label: t('Un luogo') },
  { basis: 'ideal', label: t('Un ideale') },
  { basis: 'circumstance', label: t('Una circostanza') },
]

function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function ancestryCard(cards: PrintedCard[], name: string): PrintedCard | undefined {
  return cards.find((c) => c.kind === 'ancestry' && fold(canonicalHopeFearName(c.name, 'ancestry')) === fold(canonicalHopeFearName(name, 'ancestry')))
}

export function communityCard(cards: PrintedCard[], name: string): PrintedCard | undefined {
  return cards.find((c) => c.kind === 'community' && fold(canonicalHopeFearName(c.name, 'community')) === fold(canonicalHopeFearName(name, 'community')))
}

export function subclassCards(cards: PrintedCard[], subclass: string): PrintedCard[] {
  const order = { foundation: 0, specialization: 1, mastery: 2 }
  return cards.filter((c) => c.kind === 'subclass' && fold(canonicalHopeFearName(c.name, 'subclass')) === fold(canonicalHopeFearName(subclass, 'subclass'))).sort((a, b) => order[a.stage!] - order[b.stage!])
}

/** Carta stampata che corrisponde a una carta dominio della libreria (per nome, poi livello e dominio) */
export function domainPrintedCard(cards: PrintedCard[], card: Pick<DomainCard, 'name' | 'level' | 'domain'>): PrintedCard | undefined {
  const same = cards.filter((c) => c.kind === 'domain' && fold(c.name) === fold(card.name))
  return same.find((c) => c.level === card.level && (!c.domain || c.domain === card.domain)) ?? same[0]
}

/** Privilegio letto da una carta, con l'origine o la comunità di provenienza */
function featureOf(card: PrintedCard | undefined, index: number, source: string): HeritageFeature | null {
  const f = card?.features[index]
  return f ? { name: f.name, text: f.text, source } : null
}

/** Retaggio del PG: per i PG creati prima valgono i nomi scritti in origine e comunità */
export function heritageOf(pc: Pick<PC, 'ancestry' | 'community' | 'heritage'>): PcHeritage {
  if (pc.heritage) return pc.heritage
  return {
    ancestry: {
      mode: 'standard',
      ancestries: pc.ancestry ? [pc.ancestry] : [],
      firstFrom: pc.ancestry,
      secondFrom: pc.ancestry,
      features: [emptyFeature(pc.ancestry), emptyFeature(pc.ancestry)],
      notes: '',
    },
    community: { mode: 'standard', basis: '', feature: emptyFeature(pc.community), others: '', notes: '' },
  }
}

/** Nome del retaggio proposto per un'origine mista ("Goblin-Orco") */
export function mixedLabel(ancestries: string[]): string {
  return ancestries.filter(Boolean).join('-')
}

/** Metadati facoltativi: non reinterpretare indici parziali o malformati provenienti da un file. */
export function safeAncestryFeatureIndices(raw: unknown): [0 | 1, 0 | 1] | undefined {
  if (!Array.isArray(raw) || raw.length !== 2 || (raw[0] !== 0 && raw[0] !== 1) || (raw[1] !== 0 && raw[1] !== 1)) return undefined
  return [raw[0], raw[1]]
}

/** Posizione nella carta originale, distinta dalla posizione del privilegio nella scheda. */
export function ancestryFeatureIndex(ancestry: PcAncestry, slot: 0 | 1): 0 | 1 {
  return ancestry.mode === 'mixed' ? safeAncestryFeatureIndices(ancestry.featureIndices)?.[slot] ?? slot : slot
}

/**
 * Origine standard o mista con i privilegi presi dalle carte, se caricate. Senza carta restano
 * quelli già scritti a mano, purché vengano dalla stessa origine e dallo stesso indice della carta.
 */
export function composeAncestry(prev: PcAncestry, patch: Partial<PcAncestry>, cards: PrintedCard[]): PcAncestry {
  const next: PcAncestry = { ...prev, ...patch }
  if (next.mode === 'custom') { delete next.featureIndices; return next }
  if (prev.mode !== 'mixed' && patch.featureIndices === undefined) delete next.featureIndices
  const explicit = next.mode === 'mixed' ? safeAncestryFeatureIndices(next.featureIndices) : undefined
  const indices: [0 | 1, 0 | 1] = explicit ?? [0, 1]
  if (explicit) next.featureIndices = indices
  else delete next.featureIndices
  if (next.mode === 'standard') {
    const name = next.ancestries[0] ?? ''
    next.firstFrom = name
    next.secondFrom = name
  } else {
    // i privilegi devono venire da origini del retaggio
    if (!next.ancestries.includes(next.firstFrom)) next.firstFrom = next.ancestries[0] ?? ''
    if (!next.ancestries.includes(next.secondFrom) || (!explicit && next.secondFrom === next.firstFrom && next.ancestries.length > 1)) {
      next.secondFrom = next.ancestries.find((a) => a !== next.firstFrom) ?? ''
    }
    if (explicit && ancestryIdentityName(next.firstFrom) === ancestryIdentityName(next.secondFrom) && indices[0] === indices[1]) {
      const other = next.ancestries.find((name) => ancestryIdentityName(name) !== ancestryIdentityName(next.firstFrom))
      if (other) next.secondFrom = other
      else indices[1] = indices[0] === 0 ? 1 : 0
    }
  }
  const keep = (index: 0 | 1, from: string) => {
    const found = prev.features.find((feature, slot) => ancestryIdentityName(feature.source) === ancestryIdentityName(from) && ancestryFeatureIndex(prev, slot === 0 ? 0 : 1) === index && (feature.name || feature.text))
    return found ? found.source === from ? found : { ...found, source: from } : emptyFeature(from)
  }
  next.features = [
    featureOf(ancestryCard(cards, next.firstFrom), indices[0], next.firstFrom) ?? keep(indices[0], next.firstFrom),
    featureOf(ancestryCard(cards, next.secondFrom), indices[1], next.secondFrom) ?? keep(indices[1], next.secondFrom),
  ]
  return next
}

/** Comunità standard col privilegio della carta, se caricata */
export function composeCommunity(prev: PcCommunity, name: string, cards: PrintedCard[]): PcCommunity {
  if (prev.mode === 'custom') return prev
  const fromCard = featureOf(communityCard(cards, name), 0, name)
  const kept = prev.feature.source === name ? prev.feature : emptyFeature(name)
  return { ...prev, feature: fromCard ?? kept }
}

/**
 * Retaggio con i privilegi riletti dalle carte caricate: vale anche per i PG creati prima e per
 * quelli scritti a mano prima di caricare le carte.
 */
export function resolvedHeritage(pc: Pick<PC, 'ancestry' | 'community' | 'heritage'>, cards: PrintedCard[]): PcHeritage {
  const h = heritageOf(pc)
  if (cards.length === 0) return h
  return { ancestry: composeAncestry(h.ancestry, {}, cards), community: composeCommunity(h.community, pc.community, cards) }
}

/** Avvisi sulle regole del manuale (non bloccano: il GM può sempre decidere) */
export function heritageWarnings(h: PcHeritage, ancestryName: string, communityName: string): string[] {
  const out: string[] = []
  const a = h.ancestry
  if (a.mode === 'mixed') {
    if (a.ancestries.length < 2) out.push(t('Un’origine mista comprende almeno due origini.'))
    else if (ancestryIdentityName(a.firstFrom) === ancestryIdentityName(a.secondFrom) && ancestryFeatureIndex(a, 0) === ancestryFeatureIndex(a, 1)) out.push(t('Scegli due privilegi diversi.'))
  }
  if (a.mode === 'custom' && !ancestryName.trim()) out.push(t('Dai un nome all’origine personalizzata.'))
  if (a.mode !== 'standard' && a.features.some((f) => !f.name.trim())) out.push(t('Mancano i nomi dei due privilegi dell’origine.'))
  if (h.community.mode === 'custom') {
    if (!communityName.trim()) out.push(t('Dai un nome alla comunità personalizzata.'))
    if (!h.community.basis) out.push(t('Indica se la comunità nasce da un luogo, un ideale o una circostanza.'))
    if (!h.community.feature.name.trim()) out.push(t('Manca il privilegio della comunità.'))
  }
  return out
}

/**
 * Il PG ha il privilegio in quella posizione (0 superiore, 1 inferiore) dell'origine indicata.
 * Serve ai privilegi con effetti numerici, che nell'origine mista contano solo se scelti.
 */
export function hasAncestryFeature(pc: Pick<PC, 'ancestry' | 'heritage'> & Partial<Pick<PC, 'hf'>>, ancestry: string, index: 0 | 1): boolean {
  const same = (s: string) => canonicalHopeFearName(s, 'ancestry') === canonicalHopeFearName(ancestry, 'ancestry')
  const a = pc.heritage?.ancestry
  if (!a) return ancestryFeatureEnabled(pc, index) && same(pc.ancestry)
  if (a.mode === 'custom') return false
  if (a.mode === 'standard') return ancestryFeatureEnabled(pc, index) && same(a.ancestries[0] ?? '')
  return ([0, 1] as const).some((slot) => ancestryFeatureEnabled(pc, slot) && ancestryFeatureIndex(a, slot) === index && same(slot === 0 ? a.firstFrom : a.secondFrom))
}

type AncestryIdentity = Pick<PC, 'ancestry' | 'heritage'>
export type ShapeshifterMask = NonNullable<PcExpansion['shapeshifter']>

const ancestryIdentityName = (name: string) => fold(canonicalHopeFearName(name, 'ancestry'))

/** La chiave segue i privilegi effettivi; comunità e note narrative non cambiano Maschera. */
export function currentAncestryKey(pc: AncestryIdentity): string {
  const a = pc.heritage?.ancestry
  if (!a) return ancestryIdentityName(pc.ancestry)
  if (a.mode === 'standard') return ancestryIdentityName(a.ancestries[0] ?? '')
  if (a.mode === 'mixed') {
    const key: unknown[] = ['mixed', ancestryIdentityName(a.firstFrom), ancestryIdentityName(a.secondFrom)]
    const indices = [ancestryFeatureIndex(a, 0), ancestryFeatureIndex(a, 1)]
    if (indices[0] !== 0 || indices[1] !== 1) key.push(indices)
    return JSON.stringify(key)
  }
  return pc.ancestry.trim() ? JSON.stringify(['custom', pc.ancestry.trim(), a.features.map((f) => [f.name, f.source])]) : ''
}

/** Valida solo il nuovo campo: nessuna scelta predefinita e nessuna normalizzazione delle riserve. */
export function safeShapeshifter(raw: unknown): ShapeshifterMask | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const mask = raw as Partial<ShapeshifterMask>
  if (typeof mask.ancestry !== 'string' || !mask.ancestry.trim() || (mask.feature !== 0 && mask.feature !== 1)) return undefined
  return { ancestry: mask.ancestry, feature: mask.feature }
}

/** Anche le schede idratate o ripristinate senza sanitizePc devono avere una scelta valida. */
export function shapeshifterMask(pc: AncestryIdentity & Partial<Pick<PC, 'hf'>>): ShapeshifterMask | null {
  const mask = safeShapeshifter(pc.hf?.shapeshifter)
  if (!mask) return null
  const key = currentAncestryKey(pc)
  const standard = !pc.heritage?.ancestry || pc.heritage.ancestry.mode === 'standard'
  return mask.ancestry === key || (standard && ancestryIdentityName(mask.ancestry) === key) ? { ancestry: key, feature: mask.feature } : null
}

/** Solo il Mutaforma attivo limita i privilegi; una scelta mancante resta esplicitamente sospesa. */
export function ancestryFeatureEnabled(pc: AncestryIdentity & Partial<Pick<PC, 'hf'>>, index: 0 | 1): boolean {
  return pc.hf?.transformation !== 'shapeshifter' || shapeshifterMask(pc)?.feature === index
}
