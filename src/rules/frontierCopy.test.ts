import { expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { cleanTableState, stripImportedText, withFreshIds } from './pcSheet.ts'

it('una copia non eredita legami o esplosioni di un altro proprietario; una scheda pulita elimina gli esiti di scontro', () => {
  const pc = newPc()
  pc.classState = { frontier: { lassos: [{ weaponId: 'rope', targetId: 'enemy', combatId: 'fight', effectId: 'old-owner', attackTs: 10 }], usedLassoRolls: [10], usedReactions: [], completedDynamite: [], pendingDynamite: { id: 'boom', combatId: 'fight', resourceId: 'stock', damage: 10, targets: [{ key: 'enemy:enemy', kind: 'enemy', id: 'enemy', label: 'Inventato', success: false, amount: 10, resolved: false }] } }, shotgun: { completed: [] } }
  pc.resources = [{ id: 'stock', name: 'Dinamite', current: 0, max: 1, refresh: 'manual', source: 'GM' }]
  const copy = withFreshIds(pc)
  expect(copy.classState?.frontier?.lassos).toEqual([]); expect(copy.classState?.frontier?.pendingDynamite).toBeUndefined()
  expect(copy.resources?.[0].current).toBe(0); expect(pc.classState.frontier!.lassos).toHaveLength(1)
  const clean = cleanTableState(pc)
  expect(clean.classState?.frontier).toBeUndefined(); expect(clean.classState?.shotgun).toBeUndefined()
})

it('il file condivisibile esclude istantanee del manuale e bersagli GM; l’originale completo resta intatto', () => {
  const pc = newPc()
  pc.classState = {
    dreadSpells: { pending: { id: 'cast', cardId: 'card', combatId: 'fight', mechanic: 'dread-dark-fire', targetIds: ['enemy'], roll: null, trait: 'knowledge', traitDice: 2, paidSignature: 'TESTO_PROTETTO_LIBRO', targetSignature: 'APPUNTI_PRIVATI_GM', notes: [] } },
    frontier: { lassos: [], usedLassoRolls: [], usedReactions: [], completedDynamite: [], pendingDynamite: { id: 'boom', combatId: 'fight', resourceId: 'stock', damage: 10, targets: [{ key: 'enemy:enemy', kind: 'enemy', id: 'enemy', label: 'NOME_SEGRETO_GM', success: false, amount: 10, resolved: false }] } },
    shotgun: { completed: [] },
  }
  const before = structuredClone(pc), result = stripImportedText(pc).pc
  for (const text of ['TESTO_PROTETTO_LIBRO', 'APPUNTI_PRIVATI_GM', 'NOME_SEGRETO_GM']) expect(JSON.stringify(result)).not.toContain(text)
  expect(pc).toEqual(before); expect(pc.classState.dreadSpells?.pending).toBeDefined(); expect(result.classState?.dreadSpells).toBeUndefined()
})
