// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MapPointerMarker } from './MapPointerMarker.tsx'
import { defaultPlayerScreen } from '../store/core.ts'

afterEach(() => { cleanup(); vi.useRealTimers() })
it('sparisce alla scadenza senza ricevere nuovi eventi dal GM', async () => {
  vi.useFakeTimers(); vi.setSystemTime(1_000)
  render(<MapPointerMarker settings={{ ...defaultPlayerScreen(), image: 'map', mapPointer: { id: 'p', mapKey: 'm', x: 20, y: 40, expiresAt: 6_000 } }} mapKey="m" />)
  expect(screen.getByRole('img', { name: 'Puntatore del GM' }).style.left).toBe('20%')
  await act(() => vi.advanceTimersByTimeAsync(5_001))
  expect(screen.queryByRole('img', { name: 'Puntatore del GM' })).toBeNull()
})
