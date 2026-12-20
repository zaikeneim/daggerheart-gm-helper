import { expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { resolveHfQuick } from './hopeFearQuick.ts'

it('Entra & Esci paga una Speranza e conserva un beneficio senza limite per scena inventato', () => {
  const p = { ...newPc(), classId: 'assassin' as const, hope: 4 }
  const out = resolveHfQuick(p, { kind: 'entry-exit', confirmed: true })
  expect(out.pc?.hope).toBe(3)
  expect(out.pc?.effects?.some((e) => e.id.startsWith('hf:entry-exit:'))).toBe(true)
  expect(out.pc?.resources?.some((r) => r.id.includes('entry-exit')) ?? false).toBe(false)
})
it('non concede informazioni meccaniche a classi estranee, senza conferma o senza costo', () => {
  expect(resolveHfQuick(newPc(), { kind: 'entry-exit', confirmed: true }).pc).toBeUndefined()
  expect(resolveHfQuick({ ...newPc(), classId: 'assassin', hope: 0 }, { kind: 'entry-exit', confirmed: true }).pc).toBeUndefined()
  expect(resolveHfQuick({ ...newPc(), classId: 'assassin' }, { kind: 'entry-exit', confirmed: false }).pc).toBeUndefined()
})
