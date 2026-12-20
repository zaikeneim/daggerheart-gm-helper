import type { Armor, DomainCard, Weapon } from '../types.ts'

/** Compendio in cui cercare carte, armi e armature */
export interface CompendiumLibrary {
  domainCards: DomainCard[]
  weapons: Weapon[]
  armors: Armor[]
}

/** Nome confrontabile: minuscole, senza accenti né punteggiatura */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const compact = (s: string) => s.replace(/\s+/g, '').toLowerCase()

/**
 * Stessa carta nel compendio: per id, poi per nome. Tra le due edizioni del manuale i nomi
 * cambiano e le statistiche non bastano a distinguere le carte: senza nome non si ritrova.
 */
export function matchCard(lib: DomainCard[], card: Pick<DomainCard, 'id' | 'name' | 'domain'>): DomainCard | undefined {
  const key = nameKey(card.name)
  return lib.find((c) => c.id === card.id) ?? lib.find((c) => nameKey(c.name) === key && c.domain === card.domain) ?? lib.find((c) => nameKey(c.name) === key)
}

/** Stessa arma: per id, per nome o, tra edizioni diverse, per statistiche */
export function matchWeapon(lib: Weapon[], w: Weapon): Weapon | undefined {
  const key = nameKey(w.name)
  return (
    lib.find((x) => x.id === w.id) ??
    lib.find((x) => nameKey(x.name) === key) ??
    lib.find(
      (x) =>
        x.tier === w.tier &&
        x.category === w.category &&
        x.trait.toLowerCase() === w.trait.toLowerCase() &&
        x.range === w.range &&
        compact(x.damage) === compact(w.damage) &&
        x.damageType === w.damageType &&
        x.burden === w.burden,
    )
  )
}

/** Stessa armatura: per id, per nome o per statistiche */
export function matchArmor(lib: Armor[], a: Armor): Armor | undefined {
  const key = nameKey(a.name)
  return (
    lib.find((x) => x.id === a.id) ??
    lib.find((x) => nameKey(x.name) === key) ??
    lib.find((x) => x.tier === a.tier && x.baseScore === a.baseScore && x.baseMajor === a.baseMajor && x.baseSevere === a.baseSevere)
  )
}
