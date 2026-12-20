import type { Armor, PC, PcResource } from '../types.ts'
import { t } from '../i18n/i18n.ts'

export type ArmorProperty = 'physical' | 'magic' | 'fortified' | 'warded' | 'reinforced' | 'impenetrable' | 'painful' | 'timeslowing' | 'enchanted' | 'magnificent' | 'attuned' | 'padded' | 'recall' | 'mending' | 'shining' | 'divine'

/** Titoli delle proprietà, manuale italiano e inglese. Rinforzata (gravità) e Rinforzato (soglie) restano distinte. */
const PROPERTIES: Readonly<Record<string, ArmorProperty>> = {
  fisico: 'physical', physical: 'physical',
  magico: 'magic', magic: 'magic',
  rinforzata: 'fortified', fortified: 'fortified',
  protetta: 'warded', warded: 'warded',
  rinforzato: 'reinforced', reinforced: 'reinforced',
  impenetrabile: 'impenetrable', impenetrable: 'impenetrable',
  dolorose: 'painful', painful: 'painful',
  fermatempo: 'timeslowing', timeslowing: 'timeslowing',
  incantate: 'enchanted', enchanted: 'enchanted',
  magnifico: 'magnificent', magnificent: 'magnificent',
  armonizzato: 'attuned', attuned: 'attuned',
  foderata: 'padded', padded: 'padded', lined: 'padded',
  mnemoniche: 'recall', recalling: 'recall', mnemonic: 'recall',
  rimarginante: 'mending', mending: 'mending', 'self-healing': 'mending',
  risplendente: 'shining', shining: 'shining', resplendent: 'shining',
  divina: 'divine', divine: 'divine',
}

/** Identità del titolo della proprietà, senza dedurla dal nome dell'armatura o dal testo libero. */
export function armorProperty(armor: Pick<Armor, 'feature'> | null | undefined): ArmorProperty | undefined {
  const heading = typeof armor?.feature === 'string' ? armor.feature.split(':', 1)[0].trim().toLocaleLowerCase() : undefined
  return heading && Object.hasOwn(PROPERTIES, heading) ? PROPERTIES[heading] : undefined
}

export function armorAllowsReduction(armor: Pick<Armor, 'feature'> | null | undefined, damageType: 'phy' | 'mag'): boolean {
  const property = armorProperty(armor)
  return property !== 'physical' && property !== 'magic' || damageType === (property === 'physical' ? 'phy' : 'mag')
}

/** Protetta: il danno magico cala del Punteggio di Armatura prima delle soglie, senza segnare caselle. */
export function wardedReduction(pc: Pick<PC, 'armor'>, damageType: 'phy' | 'mag', armorScore: number): number {
  return damageType === 'mag' && armorProperty(pc.armor) === 'warded' ? Math.max(0, armorScore) : 0
}

/** Rinforzato: con l'ultima Casella Armatura segnata le soglie salgono di 2, finché se ne ripara almeno una. */
export function reinforcedActive(pc: Pick<PC, 'armor' | 'armorMarked'>, armorScore: number): boolean {
  return armorProperty(pc.armor) === 'reinforced' && armorScore > 0 && pc.armorMarked >= armorScore
}

/** Dolorose: ogni Casella Armatura segnata costa anche uno Stress a chi la segna. */
export function painfulStress(pc: Pick<PC, 'armor'>, armorSlots: number): number {
  return armorProperty(pc.armor) === 'painful' ? armorSlots : 0
}

export const IMPENETRABLE_USE = 'core:armor:impenetrable'

/** Impenetrabile: una volta per riposo breve; anche il riposo lungo la rende di nuovo disponibile. */
export function impenetrableAvailable(pc: Pick<PC, 'armor' | 'resources'>): boolean {
  return armorProperty(pc.armor) === 'impenetrable' && (pc.resources?.find((r) => r.id === IMPENETRABLE_USE)?.current ?? 1) > 0
}

export function spendImpenetrable<T extends Pick<PC, 'armor' | 'resources'>>(pc: T): T {
  const use: PcResource = { id: IMPENETRABLE_USE, name: t('Impenetrabile'), source: pc.armor?.name ?? 'Armatura', max: 1, current: 0, refresh: 'rest' }
  return { ...pc, resources: [...(pc.resources ?? []).filter((r) => r.id !== IMPENETRABLE_USE), use] }
}

/** Fermatempo: reazione a un attacco in arrivo, con una Casella Armatura libera. */
export function timeslowingAvailable(pc: Pick<PC, 'armor' | 'armorMarked'>, armorScore: number): boolean {
  return armorProperty(pc.armor) === 'timeslowing' && pc.armorMarked < armorScore
}
