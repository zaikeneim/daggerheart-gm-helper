import { expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC, PcDomainCard } from '../types.ts'
import { activeDomainMechanic, isUnnaturalFleshCard, safeDomainMechanic } from './domainMechanics.ts'
import { moveDomainCard } from './domainCardMoves.ts'
import { recoverDreadArmor } from './dreadRecovery.ts'
import { applyPcEvent } from './effects.ts'
import { buildSheetFile, cleanTableState, readSheetFile, sanitizePc, withFreshIds } from './pcSheet.ts'

// Solo metadati identificativi; contenuto originale di prova, non testo del manuale.
const card: PcDomainCard = { id: 'owned', card: { id: 'imp-test', name: 'Carni Innaturali', domain: 'Dread', level: 8, type: 'Spell', recallCost: 1, source: 'import', text: 'TESTO_IMPORTATO_INVENTATO' }, inLoadout: true, exhausted: false, tokens: 3, mechanic: 'dread-unnatural-flesh' }
const hero = (): PC => ({ ...newPc(), id: 'p', level: 8, hope: 4, armorMarked: 2, stressMarked: 3, domainCards: [{ ...card }], effects: [{ id: 'other', name: 'Effetto inventato', source: 'GM', conditions: ['vulnerable'], expires: 'manual' }] })
const ctx = { id: 'roll', actorId: 'p', roll: { withHope: false, crit: false } }
const recover = (p = hero(), confirmed = true, context = ctx) => recoverDreadArmor([p], [p], context, confirmed)

it('identità verificata, non esecuzione del testo o riconoscimento approssimativo', () => {
  expect(isUnnaturalFleshCard(card.card)).toBe(true)
  expect(isUnnaturalFleshCard({ ...card.card, name: ' CARNI  INNATURALI ', domain: 'Terrore' })).toBe(true)
  for (const patch of [{ name: 'Carni Innaturali diverse' }, { domain: 'Codex' }, { type: 'Ability' }, { level: 7 }]) {
    expect(isUnnaturalFleshCard({ ...card.card, ...patch })).toBe(false)
    expect(safeDomainMechanic({ ...card.card, ...patch }, card.mechanic)).toBeUndefined()
  }
  expect(safeDomainMechanic(card.card, 'codice-arbitrario')).toBeUndefined()
  for (const raw of [null, 'test', {}, { name: 4 }]) expect(isUnnaturalFleshCard(raw)).toBe(false)
})
it('abilitare richiede conferma e sostituisce solo la configurazione generica della carta', () => {
  const p = hero(); p.domainCards[0] = { ...card, mechanic: undefined, exhausted: true, usage: { max: 2, used: 2, refresh: 'longRest', hopeCost: 2, stressCost: 1, armorCost: 0 } }
  expect(moveDomainCard(p, { kind: 'mechanic', cardId: 'owned', enabled: true, confirmed: false }).pc).toBeUndefined()
  const next = moveDomainCard(p, { kind: 'mechanic', cardId: 'owned', enabled: true, confirmed: true }).pc!
  expect(next.domainCards[0]).toMatchObject({ mechanic: card.mechanic, exhausted: false, tokens: 3 })
  expect(next.domainCards[0].usage).toBeUndefined()
  expect({ ...next, domainCards: [] }).toEqual({ ...p, domainCards: [] })
  expect(p.domainCards[0].usage?.used).toBe(2)
  expect(moveDomainCard({ ...p, domainCards: [{ ...card, permanentVault: true }] }, { kind: 'mechanic', cardId: 'owned', enabled: true, confirmed: true }).pc).toBeUndefined()
  expect(moveDomainCard({ ...p, domainCards: [{ ...card, card: { ...card.card, name: 'Altro' } }] }, { kind: 'mechanic', cardId: 'owned', enabled: true, confirmed: true }).pc).toBeUndefined()
})
it('l’automatismo esclude il pagamento generico; disabilitare non restituisce risorse o ricariche', () => {
  const p = hero()
  expect(moveDomainCard(p, { kind: 'use', cardId: 'owned' }).pc).toBeUndefined()
  expect(moveDomainCard(p, { kind: 'resetUsage', cardId: 'owned', confirmed: true }).pc).toBeUndefined()
  expect(moveDomainCard(p, { kind: 'configure', cardId: 'owned', usage: { max: 1, refresh: 'rest', hopeCost: 2, stressCost: 0, armorCost: 0 } }).pc).toBeUndefined()
  const disabled = moveDomainCard(p, { kind: 'mechanic', cardId: 'owned', enabled: false, confirmed: true }).pc!
  expect(activeDomainMechanic(disabled, 'dread-unnatural-flesh')).toBeUndefined()
  expect({ ...disabled, domainCards: [] }).toEqual({ ...p, domainCards: [] })
  expect(disabled.domainCards[0].tokens).toBe(3)
})
it('recupero paga 2 Speranze e libera una sola Armatura, senza alterare Stress, PF o altri PG', () => {
  const p = hero(), absent = { ...newPc(), id: 'out', hope: 6 }
  const out = recoverDreadArmor([p, absent], [p], ctx, true).pcs!
  expect(out[0]).toMatchObject({ hope: 2, armorMarked: 1, stressMarked: 3, hpMarked: 0 })
  expect(out[0].effects).toContainEqual(p.effects![0]); expect(out[1]).toBe(absent)
  expect(p.hope).toBe(4); expect(p.armorMarked).toBe(2)
  expect(recoverDreadArmor(out, [out[0]], ctx, true).pcs).toBeUndefined()
})
it('conferma e Paura effettiva sono obbligatorie; Speranza e critici non attivano recuperi', () => {
  expect(recover(hero(), false).pcs).toBeUndefined()
  expect(recover(hero(), true, { ...ctx, id: '' }).pcs).toBeUndefined()
  expect(recover(hero(), true, { ...ctx, roll: { withHope: true, crit: false } }).pcs).toBeUndefined()
  expect(recover(hero(), true, { ...ctx, roll: { withHope: false, crit: true } }).pcs).toBeUndefined()
})
it('carta attiva, gruppo, capacità di agire e costo disponibili prima di qualunque modifica', () => {
  const p = hero()
  for (const patch of [{ hope: 1 }, { hope: NaN }, { armorMarked: 0 }, { armorMarked: NaN }, { dead: true }, { unconscious: true }, { hpMarked: p.hpMax }, { domainCards: [] }, { domainCards: [{ ...card, inLoadout: false }] }, { domainCards: [{ ...card, permanentVault: true }] }, { domainCards: [{ ...card, mechanic: undefined }] }]) {
    expect(recover({ ...p, ...patch }).pcs).toBeUndefined()
  }
  expect(recoverDreadArmor([p], [], ctx, true).pcs).toBeUndefined()
  expect(recoverDreadArmor([], [p], ctx, true).pcs).toBeUndefined()
})
it('un evento è unico anche dopo disabilitazione; un tiro nuovo non accumula marker storici', () => {
  const first = recover().pcs![0]
  const off = moveDomainCard(first, { kind: 'mechanic', cardId: 'owned', enabled: false, confirmed: true }).pc!
  const on = moveDomainCard(off, { kind: 'mechanic', cardId: 'owned', enabled: true, confirmed: true }).pc!
  expect(recover(on).pcs).toBeUndefined()
  const second = recover(on, true, { ...ctx, id: 'roll2' }).pcs![0]
  expect(second).toMatchObject({ hope: 0, armorMarked: 0 })
  expect(second.effects?.filter((e) => e.id.startsWith('dread:unnatural-flesh:'))).toHaveLength(1)
  expect(applyPcEvent(second, 'action').effects).toEqual(hero().effects)
})
it('import valida il collegamento senza ricavarlo dal testo e non ignora limiti personalizzati', () => {
  const p = hero()
  expect((sanitizePc(p) as PC).domainCards[0].mechanic).toBe(card.mechanic)
  for (const own of [{ ...card, mechanic: 'sconosciuto' }, { ...card, card: { ...card.card, level: 1 } }, { ...card, usage: { max: 1, used: 1, refresh: 'rest', hopeCost: 2, stressCost: 0, armorCost: 0 } }]) {
    expect((sanitizePc({ ...p, domainCards: [own] }) as PC).domainCards[0].mechanic).toBeUndefined()
  }
  const noFlag = { ...p, domainCards: [{ ...card, mechanic: undefined }] }
  expect((sanitizePc(noFlag) as PC).domainCards[0].mechanic).toBeUndefined()
})
it('copia, export condivisibile e pulizia conservano la configurazione, non i testi importati', () => {
  const p = hero(), copy = withFreshIds(p)
  expect(copy.domainCards[0].id).not.toBe('owned'); expect(copy.domainCards[0].mechanic).toBe(card.mechanic)
  expect(cleanTableState(p)).toMatchObject({ armorMarked: 0, stressMarked: 0, domainCards: [{ mechanic: card.mechanic, tokens: 0 }] })
  const file = buildSheetFile([p], { mode: 'shareable', clean: false, includeNotes: false })
  expect(JSON.stringify(file)).not.toContain('TESTO_IMPORTATO_INVENTATO')
  const read = readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0]
  expect(read.domainCards[0]).toMatchObject({ mechanic: card.mechanic, card: { text: '' } })
})
