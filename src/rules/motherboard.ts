import type { CampaignTracker, PC, Tier } from '../types.ts'
import { tierOfLevel } from './constants.ts'
import { rollDie, type Rng } from './dice.ts'
import { formatNumber, t, tn } from '../i18n/i18n.ts'

/**
 * Modello di campagna «La Scheda Madre» (Manuale Base, cap. 5, pp. 307–309 stampate): Ikonis con caselle di
 * potenziamento, rottami in tre categorie, reliquie e quantum al posto dell'oro. Nel repository solo numeri e nomi
 * brevi delle tabelle; i potenziamenti li scrive il GM, senza il catalogo del modulo cartaceo.
 */

export type ScrapCategory = 'fragments' | 'metals' | 'components'

export interface ScrapItem {
  id: string
  name: string
  /** Soglia del dado e valore in quantum */
  value: number
}

export const SCRAP: Record<ScrapCategory, { name: string; die: number; items: ScrapItem[] }> = {
  fragments: {
    name: t('Frammenti'),
    die: 6,
    items: [
      { id: 'gear', name: t('Ingranaggio'), value: 1 },
      { id: 'coil', name: t('Bobina'), value: 2 },
      { id: 'cable', name: t('Cavo'), value: 3 },
      { id: 'trigger', name: t('Innesco'), value: 4 },
      { id: 'lens', name: t('Lente'), value: 5 },
      { id: 'crystal', name: t('Cristallo'), value: 6 },
    ],
  },
  metals: {
    name: t('Metalli'),
    die: 8,
    items: [
      { id: 'aluminum', name: t('Alluminio'), value: 1 },
      { id: 'copper', name: t('Rame'), value: 3 },
      { id: 'cobalt', name: t('Cobalto'), value: 5 },
      { id: 'silver', name: t('Argento'), value: 6 },
      { id: 'platinum', name: t('Platino'), value: 7 },
      { id: 'gold', name: t('Oro'), value: 8 },
    ],
  },
  components: {
    name: t('Componenti'),
    die: 10,
    items: [
      { id: 'fuse', name: t('Fusibile'), value: 1 },
      { id: 'circuit', name: t('Circuito'), value: 3 },
      { id: 'disc', name: t('Disco'), value: 6 },
      { id: 'relay', name: t('Relè'), value: 8 },
      { id: 'capacitor', name: t('Condensatore'), value: 9 },
      { id: 'battery', name: t('Batteria'), value: 10 },
    ],
  },
}

export const SCRAP_CATEGORIES = Object.keys(SCRAP) as ScrapCategory[]
export const ALL_SCRAP = SCRAP_CATEGORIES.flatMap((c) => SCRAP[c].items.map((item) => ({ ...item, category: c })))
export const RELIC_VALUE = 20
export const START_QUANTUM = 5

export const scrapItem = (id: string) => ALL_SCRAP.find((s) => s.id === id)

/** Il risultato del dado prende la soglia più alta che non lo supera */
export function scrapFromRoll(category: ScrapCategory, roll: number): ScrapItem | null {
  const { die, items } = SCRAP[category]
  if (!Number.isInteger(roll) || roll < 1 || roll > die) return null
  return [...items].reverse().find((i) => i.value <= roll) ?? null
}

export type ScrapCounts = Record<ScrapCategory, number>
export type ResidueShare = 'some' | 'mostly' | 'only'
export type SalvageDifficulty = 'easy' | 'normal' | 'hard' | 'veryHard'

export const RESIDUE_SHARE: Record<ResidueShare, string> = { some: t('Alcuni residui'), mostly: t('Soprattutto residui'), only: t('Solo residui') }
export const SALVAGE_DIFFICULTY: Record<SalvageDifficulty, string> = { easy: t('Scontro facile'), normal: t('Scontro normale'), hard: t('Scontro difficile'), veryHard: t('Scontro molto difficile') }

const counts = (fragments: number, metals: number, components: number): ScrapCounts => ({ fragments, metals, components })

/** Tabella guida dei rottami recuperati dopo uno scontro: quanti dadi per categoria, per ogni giocatore */
export const SALVAGE_GUIDE: Record<ResidueShare, Record<SalvageDifficulty, ScrapCounts>> = {
  some: { easy: counts(2, 0, 0), normal: counts(2, 1, 0), hard: counts(2, 1, 1), veryHard: counts(2, 2, 1) },
  mostly: { easy: counts(2, 1, 0), normal: counts(2, 2, 1), hard: counts(3, 2, 1), veryHard: counts(3, 3, 2) },
  only: { easy: counts(2, 1, 1), normal: counts(3, 2, 2), hard: counts(3, 3, 2), veryHard: counts(4, 3, 3) },
}

export interface MotherboardDesign {
  id: string
  name: string
  /** Precompilazione dei potenziamenti base: rango minimo del PG */
  tier: Tier
  cost: Record<string, number>
  relics: number
  note: string
}

export interface MotherboardUpgrade {
  id: string
  designId: string | null
  name: string
  note: string
  installed: boolean
  /** Materiali spesi alla creazione: tornano smontando il potenziamento */
  spent: { scrap: Record<string, number>; relics: { id: string; name: string }[] }
}

export interface MotherboardPc {
  quantum: number
  scrap: Record<string, number>
  relics: { id: string; name: string }[]
  upgrades: MotherboardUpgrade[]
}

export interface MotherboardState {
  enabled: boolean
  pcs: Record<string, MotherboardPc>
  designs: MotherboardDesign[]
  /** Scorte della baracca dei rottami per la giornata in corso */
  shop?: Record<string, number>
}

export const emptyMotherboard = (): MotherboardState => ({ enabled: false, pcs: {}, designs: [] })
export const emptyMotherboardPc = (): MotherboardPc => ({ quantum: START_QUANTUM, scrap: {}, relics: [], upgrades: [] })

export const pcOf = (state: MotherboardState, pcId: string): MotherboardPc => state.pcs[pcId] ?? emptyMotherboardPc()
const withPc = (state: MotherboardState, pcId: string, pc: MotherboardPc): MotherboardState => ({ ...state, pcs: { ...state.pcs, [pcId]: pc } })

/** Caselle di potenziamento dell'Ikonis: due al rango 1, una in più a ogni rango successivo */
export const upgradeSlots = (level: number): number => tierOfLevel(level) + 1

/** Bonus del privilegio «Vincolato» dell'Ikonis: il livello del PG ai tiri di danno */
export const boundDamageBonus = (level: number): number => level

/** Il quantum nei prezzi del manuale: 10 = una manciata, 100 = un sacco, 1000 = un forziere */
export function quantumToGold(quantum: number): string {
  const amount = (value: number, digits: number) => ({ n: formatNumber(value, { maximumFractionDigits: digits }) })
  if (quantum >= 1000) return tn(quantum / 1000, '{n} forziere', '{n} forzieri', amount(quantum / 1000, 2))
  if (quantum >= 100) return tn(quantum / 100, '{n} sacco', '{n} sacchi', amount(quantum / 100, 2))
  return tn(quantum / 10, '{n} manciata', '{n} manciate', amount(quantum / 10, 1))
}

export type SalvageRolls = Record<ScrapCategory, number[]>

/** Dadi tirati dall'app per un giocatore, nelle quantità stabilite dal GM */
export function rollSalvage(dice: ScrapCounts, rng: Rng = Math.random): SalvageRolls {
  return {
    fragments: Array.from({ length: dice.fragments }, () => rollDie(SCRAP.fragments.die, rng)),
    metals: Array.from({ length: dice.metals }, () => rollDie(SCRAP.metals.die, rng)),
    components: Array.from({ length: dice.components }, () => rollDie(SCRAP.components.die, rng)),
  }
}

/** Un pezzo per dado; i risultati fuori dal dado della categoria rendono nullo l'intero recupero */
export function applySalvage(state: MotherboardState, pcId: string, rolls: SalvageRolls): { state?: MotherboardState; gained?: ScrapItem[]; problem?: string } {
  if (!state.enabled) return { problem: t('Il modulo La Scheda Madre non è attivo in questa campagna.') }
  const gained: ScrapItem[] = []
  for (const category of SCRAP_CATEGORIES) {
    for (const roll of rolls[category]) {
      const item = scrapFromRoll(category, roll)
      if (!item) return { problem: t('{name}: ogni risultato va da 1 a {die}.', { name: SCRAP[category].name, die: SCRAP[category].die }) }
      gained.push(item)
    }
  }
  if (!gained.length) return { problem: t('Nessun dado da tirare.') }
  const pc = pcOf(state, pcId)
  const scrap = { ...pc.scrap }
  for (const item of gained) scrap[item.id] = (scrap[item.id] ?? 0) + 1
  return { state: withPc(state, pcId, { ...pc, scrap }), gained }
}

export function addRelic(state: MotherboardState, pcId: string, relic: { id: string; name: string }): { state?: MotherboardState; problem?: string } {
  if (!state.enabled) return { problem: t('Il modulo La Scheda Madre non è attivo in questa campagna.') }
  if (!relic.name.trim()) return { problem: t('Dai un nome alla reliquia, legato al residuo sconfitto.') }
  const pc = pcOf(state, pcId)
  return { state: withPc(state, pcId, { ...pc, relics: [...pc.relics, { id: relic.id, name: relic.name.trim() }] }) }
}

/** Scorte giornaliere della baracca: 1d10 per ogni Frammento, 1d8 per ogni Metallo, 1d6 per ogni Componente */
export function rollShopStock(rng: Rng = Math.random): Record<string, number> {
  const stockDie: Record<ScrapCategory, number> = { fragments: 10, metals: 8, components: 6 }
  return Object.fromEntries(ALL_SCRAP.map((s) => [s.id, rollDie(stockDie[s.category], rng)]))
}

/** Compra (quantità positiva) o vende (negativa) rottami al loro valore; la vendita di reliquie vale 20 */
export function tradeScrap(state: MotherboardState, pcId: string, scrapId: string, delta: number): { state?: MotherboardState; problem?: string } {
  const item = scrapItem(scrapId)
  if (!state.enabled) return { problem: t('Il modulo La Scheda Madre non è attivo in questa campagna.') }
  if (!item || !Number.isSafeInteger(delta) || delta === 0) return { problem: t('Scegli un rottame e una quantità.') }
  const pc = pcOf(state, pcId)
  const owned = pc.scrap[scrapId] ?? 0
  if (delta < 0) {
    if (owned < -delta) return { problem: t('Non ci sono abbastanza pezzi di {name} da vendere.', { name: item.name }) }
    return { state: withPc(state, pcId, { ...pc, quantum: pc.quantum + item.value * -delta, scrap: { ...pc.scrap, [scrapId]: owned + delta } }) }
  }
  const price = item.value * delta
  if (pc.quantum < price) return { problem: t('Servono {price} quantum.', { price }) }
  const stock = state.shop?.[scrapId]
  if (stock === undefined) return { problem: t('Tira prima le scorte della baracca per oggi.') }
  if (stock < delta) return { problem: t('La baracca ha solo {stock} pezzi di {name}.', { stock, name: item.name }) }
  return {
    state: { ...withPc(state, pcId, { ...pc, quantum: pc.quantum - price, scrap: { ...pc.scrap, [scrapId]: owned + delta } }), shop: { ...state.shop, [scrapId]: stock - delta } },
  }
}

export function sellRelic(state: MotherboardState, pcId: string, relicId: string): { state?: MotherboardState; problem?: string } {
  const pc = pcOf(state, pcId)
  if (!state.enabled || !pc.relics.some((r) => r.id === relicId)) return { problem: t('Reliquia non trovata.') }
  return { state: withPc(state, pcId, { ...pc, quantum: pc.quantum + RELIC_VALUE, relics: pc.relics.filter((r) => r.id !== relicId) }) }
}

/** Costo scritto dal GM, es. «Bobina 2, Argento 1, Reliquia 1»: nomi delle tabelle, senza accenti né maiuscole */
export function parseCost(text: string): { cost?: Record<string, number>; relics?: number; problem?: string } {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
  const cost: Record<string, number> = {}
  let relics = 0
  for (const part of text.split(/[,;]+/).map((p) => p.trim()).filter(Boolean)) {
    const match = part.match(/^(.*?)\s*(?:x\s*)?(\d+)$/i)
    const name = fold(match ? match[1] : part)
    const qty = match ? Number(match[2]) : 1
    if (!Number.isSafeInteger(qty) || qty < 1) return { problem: t('Quantità non valida in «{part}».', { part }) }
    if (name === 'reliquia' || name === 'reliquie' || name === fold(t('Reliquia')) || name === fold(t('Reliquie'))) {
      relics += qty
      continue
    }
    const item = ALL_SCRAP.find((s) => fold(s.name) === name)
    if (!item) return { problem: t('«{trim}» non è un rottame delle tabelle (né «Reliquia»).', { trim: part.trim() }) }
    cost[item.id] = (cost[item.id] ?? 0) + qty
  }
  if (!Object.keys(cost).length && !relics) return { problem: t('Scrivi almeno un materiale, es. «Bobina 2, Argento 1».') }
  return { cost, relics }
}

export const formatCost = (cost: Record<string, number>, relics: number): string =>
  [...Object.entries(cost).map(([id, n]) => `${scrapItem(id)?.name ?? id} ${n}`), ...(relics ? [t('Reliquia {relics}', { relics })] : [])].join(', ')

/** Mossa d'interludio: spende i rottami (e reliquie qualsiasi) del progetto se il rango lo consente */
export function craftUpgrade(state: MotherboardState, pc: PC, designId: string, id: string): { state?: MotherboardState; problem?: string } {
  const design = state.designs.find((d) => d.id === designId)
  if (!state.enabled || !design) return { problem: t('Progetto non trovato.') }
  if (!design.cost || typeof design.cost !== 'object' || Array.isArray(design.cost) || !Number.isSafeInteger(design.relics) || design.relics < 0 || Object.entries(design.cost).some(([sid, n]) => !scrapItem(sid) || !Number.isSafeInteger(n) || n < 0)) return { problem: t('Costo del progetto non valido: correggi rottami e reliquie.') }
  if (tierOfLevel(pc.level) < design.tier) return { problem: t('{name} richiede un PG di rango {tier}.', { name: design.name, tier: design.tier }) }
  const own = pcOf(state, pc.id)
  if (Object.keys(design.cost).some((sid) => !Number.isSafeInteger(own.scrap[sid] ?? 0) || (own.scrap[sid] ?? 0) < 0)) return { problem: t('Scorta di rottami non valida: correggi le quantità prima di creare.') }
  const missing = Object.entries(design.cost).filter(([sid, n]) => (own.scrap[sid] ?? 0) < n)
  if (missing.length) return { problem: t('Mancano: {v}.', { v: missing.map(([sid, n]) => `${scrapItem(sid)?.name ?? sid} ${n - (own.scrap[sid] ?? 0)}`).join(', ') }) }
  if (own.relics.length < design.relics) return { problem: t('Servono {relics} reliquie.', { relics: design.relics }) }
  const scrap = { ...own.scrap }
  for (const [sid, n] of Object.entries(design.cost)) scrap[sid] -= n
  const relics = own.relics.slice(design.relics)
  const upgrade: MotherboardUpgrade = { id, designId: design.id, name: design.name, note: design.note, installed: false, spent: { scrap: { ...design.cost }, relics: own.relics.slice(0, design.relics) } }
  return { state: withPc(state, pc.id, { ...own, scrap, relics, upgrades: [...own.upgrades, upgrade] }) }
}

/** Addestramento Ikonis del Guerriero: un potenziamento già creato e installato, senza costo */
export function grantStartingUpgrade(state: MotherboardState, pc: PC, designId: string, id: string): { state?: MotherboardState; problem?: string } {
  const design = state.designs.find((d) => d.id === designId)
  if (!state.enabled || !design) return { problem: t('Progetto non trovato.') }
  if (pc.classId !== 'warrior') return { problem: t('L’Addestramento Ikonis sostituisce un privilegio del Guerriero.') }
  const own = pcOf(state, pc.id)
  if (own.upgrades.some((u) => u.note.includes('Addestramento Ikonis'))) return { problem: t('Il potenziamento iniziale è già stato assegnato.') }
  const upgrade: MotherboardUpgrade = { id, designId: design.id, name: design.name, note: t('{note}Addestramento Ikonis', { note: design.note ? `${design.note} · ` : '' }), installed: true, spent: { scrap: {}, relics: [] } }
  return { state: withPc(state, pc.id, { ...own, upgrades: [...own.upgrades, upgrade] }) }
}

/** Installa o rimuove; si scambiano negli interludi, entro le caselle del rango */
export function setInstalled(state: MotherboardState, pc: PC, upgradeId: string, installed: boolean, interlude = false): { state?: MotherboardState; problem?: string } {
  if (!interlude) return { problem: t('Conferma che il PG si trovi durante un interludio prima di scambiare i potenziamenti.') }
  const own = pcOf(state, pc.id)
  const target = own.upgrades.find((u) => u.id === upgradeId)
  if (!state.enabled || !target) return { problem: t('Potenziamento non trovato.') }
  const used = own.upgrades.filter((u) => u.installed && u.id !== upgradeId).length
  if (installed && used >= upgradeSlots(pc.level)) return { problem: t('L’Ikonis ha {upgradeSlots} caselle, tutte occupate: togline uno prima.', { upgradeSlots: upgradeSlots(pc.level) }) }
  return { state: withPc(state, pc.id, { ...own, upgrades: own.upgrades.map((u) => (u.id === upgradeId ? { ...u, installed } : u)) }) }
}

/** Smontare restituisce i materiali registrati alla creazione */
export function dismantleUpgrade(state: MotherboardState, pcId: string, upgradeId: string): { state?: MotherboardState; problem?: string } {
  const own = pcOf(state, pcId)
  const target = own.upgrades.find((u) => u.id === upgradeId)
  if (!state.enabled || !target) return { problem: t('Potenziamento non trovato.') }
  const scrap = { ...own.scrap }
  for (const [sid, n] of Object.entries(target.spent.scrap)) scrap[sid] = (scrap[sid] ?? 0) + n
  return { state: withPc(state, pcId, { ...own, scrap, relics: [...own.relics, ...target.spent.relics], upgrades: own.upgrades.filter((u) => u.id !== upgradeId) }) }
}

/** Traccia della Corruzione del compagno residuo: a inizio interludio il ranger tira il Dado Paura, con 1 segna */
export const corruptionMarks = (fearDie: number): number => (fearDie === 1 ? 1 : 0)

/** Nome del tracciato per PG creato dal modello (strumenti della campagna) */
export const CORRUPTION_TRACKER = 'Corruzione del compagno'

/** Segna o ripara (−1d4) entro i limiti del tracciato; all'ultima casella il residuo è perso */
export function adjustCorruption(t: CampaignTracker, pcId: string, delta: number): { tracker: CampaignTracker; value: number; lost: boolean } {
  const current = t.pcValues[pcId] ?? 0
  const raw = current + delta
  const value = Math.max(t.min, t.max === null ? raw : Math.min(t.max, raw))
  return { tracker: { ...t, pcValues: { ...t.pcValues, [pcId]: value } }, value, lost: delta > 0 && t.max !== null && value >= t.max }
}
