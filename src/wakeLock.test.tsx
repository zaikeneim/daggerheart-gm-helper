// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setWakeLockPref, useWakeLock } from './wakeLock.ts'

function Probe() {
  useWakeLock()
  return null
}

const released = vi.fn()
const request = vi.fn(async () => {
  const sentinel = { released: false, release: async () => {
    sentinel.released = true
    released()
  } }
  return sentinel
})

beforeEach(() => {
  vi.clearAllMocks()
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
  setWakeLockPref(false)
})
afterEach(cleanup)

describe('schermo sempre acceso', () => {
  it('spento di default; acceso chiede il blocco e lo rilascia quando si spegne', async () => {
    render(<Probe />)
    expect(request).not.toHaveBeenCalled()
    await act(async () => setWakeLockPref(true))
    expect(request).toHaveBeenCalledWith('screen')
    await act(async () => setWakeLockPref(false))
    expect(released).toHaveBeenCalled()
  })

  it('segue la preferenza cambiata nell’altra finestra', async () => {
    render(<Probe />)
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'cuore-della-tavola:schermo-acceso', newValue: '1' }))
    })
    expect(request).toHaveBeenCalledTimes(1)
  })
})
