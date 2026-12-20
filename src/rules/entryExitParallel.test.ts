import { expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { grantEntryExitInfo, prepareEntryExitRoll } from './entryExit.ts'
import { buildSheetFile } from './pcSheet.ts'

const hero = () => ({ ...newPc(), classId: 'assassin' as const, hope: 4 })
it('due informazioni restano indipendenti, senza perdere quella già pagata', () => {
  const first = grantEntryExitInfo(hero(), 'first'), second = grantEntryExitInfo(first, 'second')
  expect(second.effects?.filter((e) => e.id.startsWith('hf:entry-exit:'))).toHaveLength(2)
  const used = prepareEntryExitRoll(second, 'hf:entry-exit:second')
  expect(used.advantage).toBe(1)
  expect(used.pc?.effects?.map((e) => e.id)).toEqual(['hf:entry-exit:first'])
})
it('se il tiro usa due informazioni, entrambe si consumano senza moltiplicare il vantaggio', () => {
  const pc = grantEntryExitInfo(grantEntryExitInfo(hero(), 'first'), 'second')
  const used = prepareEntryExitRoll(pc, ['hf:entry-exit:first', 'hf:entry-exit:second'])
  expect(used.advantage).toBe(1)
  expect(used.pc?.effects).toEqual([])
})
it('il riferimento narrativo è privato anche se l’effetto meccanico viene condiviso', () => {
  const pc = grantEntryExitInfo(hero(), 'first')
  pc.effects![0].name = 'GM_ONLY ingresso inventato'
  const shared = buildSheetFile([pc], { mode: 'shareable', clean: false, includeNotes: false })
  expect(JSON.stringify(shared)).not.toContain('GM_ONLY')
  expect(shared.pcs[0].effects?.[0].id).toBe('hf:entry-exit:first')
})
