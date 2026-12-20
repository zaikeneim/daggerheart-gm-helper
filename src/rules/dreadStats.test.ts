import { expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { pcStats } from './equipment.ts'

const card = { id: 'c', name: 'Carni Innaturali', domain: 'Dread', level: 8, type: 'Spell' as const, recallCost: 1, text: 'Segnaposto originale di prova.', source: 'import' as const }
const base = { ...newPc(), classId: 'wizard' as const, subclass: 'Scuola della Conoscenza', level: 8, stressMarked: 3 }
const owned = { id: 'o', card, inLoadout: true, exhausted: false, tokens: 0 }
it('Carni Innaturali richiede l’abilitazione esplicita e segue lo Stress attuale', () => {
  const plain = pcStats({ ...base, domainCards: [owned] })
  const active = { ...owned, mechanic: 'dread-unnatural-flesh' as const }
  expect(pcStats({ ...base, domainCards: [active] }).major).toBe(plain.major + 3)
  expect(pcStats({ ...base, stressMarked: 4, domainCards: [active] }).severe).toBe(plain.severe + 4)
  expect(pcStats({ ...base, stressMarked: 0, domainCards: [active] }).major).toBe(plain.major)
})
it('la carta in riserva o ritirata non modifica le soglie; copie non cumulano lo stesso privilegio', () => {
  const plain = pcStats(base), active = { ...owned, mechanic: 'dread-unnatural-flesh' as const }
  expect(pcStats({ ...base, domainCards: [{ ...active, inLoadout: false }] }).major).toBe(plain.major)
  expect(pcStats({ ...base, domainCards: [{ ...active, permanentVault: true }] }).major).toBe(plain.major)
  expect(pcStats({ ...base, domainCards: [active, { ...active, id: 'seconda' }] }).major).toBe(plain.major + 3)
})
