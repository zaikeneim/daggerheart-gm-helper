import { beforeEach, describe, expect, it } from 'vitest'
import { SheetError } from '../rules/pcSheet.ts'
import { buildFullBackup } from '../storage/fullBackup.ts'
import { useStore } from '../store/useStore.ts'
import { pcsFromBackup } from './pcSources.ts'

beforeEach(() => useStore.getState().resetAll())

function partyOfTwo() {
  const { addPc, updatePc } = useStore.getState()
  updatePc(addPc(), { name: 'Aria' })
  updatePc(addPc(), { name: 'Bruno' })
  return useStore.getState().exportBackup()
}

describe('PG da un backup', () => {
  it('legge i PG di un backup semplice', () => {
    const backup = JSON.parse(JSON.stringify(partyOfTwo()))
    expect(pcsFromBackup(backup).pcs.map((p) => p.name)).toEqual(['Aria', 'Bruno'])
  })

  it('legge i PG di un backup completo senza toccare i file', async () => {
    const full = JSON.parse(JSON.stringify(await buildFullBackup(partyOfTwo(), null, [], async () => undefined)))
    expect(pcsFromBackup(full).pcs).toHaveLength(2)
  })

  it('rifiuta un JSON che non è né scheda né backup', () => {
    expect(() => pcsFromBackup({ hello: 'mondo' })).toThrow(SheetError)
  })
})
