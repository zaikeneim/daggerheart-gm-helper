import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type AutosaveDeps, type AutosaveHandle, autosaveNow, loadAutosaveStatus, stopAutosave, useAutosave } from './autosaveFile.ts'

function handle(permission: 'granted' | 'prompt' | 'denied', afterRequest: 'granted' | 'denied' = 'granted') {
  const written: string[] = []
  let state = permission
  const h: AutosaveHandle = {
    name: 'campagna.cuore-backup.json',
    queryPermission: async () => state,
    requestPermission: async () => (state = afterRequest),
    createWritable: async () => ({ write: async (d) => void written.push(String(d)), close: async () => undefined }),
  }
  return { h, written }
}

let stored: AutosaveHandle | null
const deps = (): AutosaveDeps => ({
  loadHandle: async () => stored,
  saveHandle: async (x) => void (stored = x),
  backupJson: async () => '{"backup":true}',
  onSaved: vi.fn(),
  now: () => 1234,
})

beforeEach(() => {
  stored = null
  useAutosave.setState({ fileName: null, lastSavedAt: null, needsPermission: false, lastError: null })
})

describe('salvataggio automatico su file', () => {
  it('senza file non fa nulla; con il permesso scrive il backup e lo conta come backup', async () => {
    expect(await autosaveNow(deps(), false)).toBe('no-file')
    const { h, written } = handle('granted')
    stored = h
    const d = deps()
    expect(await autosaveNow(d, false)).toBe('saved')
    expect(written).toEqual(['{"backup":true}'])
    expect(d.onSaved).toHaveBeenCalled()
    expect(useAutosave.getState()).toMatchObject({ fileName: 'campagna.cuore-backup.json', lastSavedAt: 1234 })
  })

  it('dopo un riavvio chiede il permesso solo con un clic del GM', async () => {
    const { h, written } = handle('prompt')
    stored = h
    await loadAutosaveStatus(deps())
    expect(useAutosave.getState().needsPermission).toBe(true)
    expect(await autosaveNow(deps(), false)).toBe('needs-permission')
    expect(written).toEqual([])
    expect(await autosaveNow(deps(), true)).toBe('saved')
    expect(useAutosave.getState().needsPermission).toBe(false)
  })

  it('permesso negato: resta in pausa; «Smetti» dimentica il file', async () => {
    stored = handle('prompt', 'denied').h
    expect(await autosaveNow(deps(), true)).toBe('denied')
    await stopAutosave(deps())
    expect(stored).toBeNull()
    expect(useAutosave.getState().fileName).toBeNull()
  })
})
