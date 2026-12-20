import { describe, expect, it, vi } from 'vitest'
import { buildFullBackup, detectBackupKind, parseFullBackup, restoreFiles } from './fullBackup.ts'

const state = { version: 5, pcs: [], fear: 0 } as any

describe('backup completo', () => {
  it('esporta solo i file consentiti e conserva byte e tipo', async () => {
    const backup = await buildFullBackup(state, null, ['map:custom-a', 'book:index'], async () => new Blob(['ciao'], { type: 'text/plain' }))
    expect(backup.files).toHaveLength(1)
    expect(backup.files[0]).toMatchObject({ key: 'map:custom-a', type: 'text/plain', size: 4 })
    const restored: Blob[] = []
    await restoreFiles(backup.files, async (_key, blob) => void restored.push(blob))
    expect(await restored[0].text()).toBe('ciao')
  })

  it('rifiuta formato, chiave, base64 e dimensione non validi', () => {
    expect(() => parseFullBackup({})).toThrow()
    const backup = { format: 'cuore-della-tavola/full-backup', schemaVersion: 1, exportedAt: '', state, handoutKey: null, files: [{ key: 'book:index', type: 'text/plain', size: 1, data: 'YQ==' }] }
    expect(() => parseFullBackup(backup)).toThrow('non consentita')
    expect(() => parseFullBackup({ ...backup, files: [{ key: 'handout:x', type: '', size: 1, data: '!' }] })).toThrow('Base64')
    expect(() => parseFullBackup({ ...backup, files: [{ key: 'handout:x', type: '', size: 2, data: 'YQ==' }] })).toThrow('Dimensione')
  })

  it('riconosce backup completo e legacy e interrompe il ripristino al primo errore', async () => {
    expect(detectBackupKind({ format: 'cuore-della-tavola/full-backup' })).toBe('full')
    expect(detectBackupKind(state)).toBe('legacy')
    await expect(restoreFiles([{ key: 'handout:a', type: '', size: 1, data: 'YQ==' }, { key: 'handout:b', type: '', size: 1, data: 'Yg==' }], async () => { throw new Error('stop') })).rejects.toThrow('stop')
  })

  it('audio solo su richiesta, riletto e ripristinato; oltre i 200 MB si ferma prima', async () => {
    const read = async (key: string) => new Blob([key], { type: key.startsWith('audio:') ? 'audio/wav' : 'image/png' })
    const keys = ['map:custom-a', 'audio:pioggia', 'book:index']
    const without = await buildFullBackup(state, null, keys, read)
    expect(without.files.map((f) => f.key)).toEqual(['map:custom-a'])
    const withAudio = await buildFullBackup(state, null, keys, read, { audio: true })
    expect(withAudio.files.map((f) => f.key)).toEqual(['map:custom-a', 'audio:pioggia'])
    // il file con l'audio si rilegge: la chiave audio è accettata
    expect(parseFullBackup(JSON.parse(JSON.stringify(withAudio))).files).toHaveLength(2)
    const huge = async () => ({ size: 150 * 1024 * 1024, type: 'audio/wav', arrayBuffer: async () => new ArrayBuffer(1) }) as unknown as Blob
    await expect(buildFullBackup(state, null, ['audio:a', 'audio:b'], huge, { audio: true })).rejects.toThrow('200 MB')
  })

  it.each([false, true])('rifiuta la somma degli allegati oltre 200 MB anche con audio=%s prima di leggere il file eccedente', async (audio) => {
    // Metadati sintetici: verifica il limite senza allocare centinaia di MB nel test.
    const firstBytes = vi.fn(async () => new ArrayBuffer(1)), excessBytes = vi.fn(async () => new ArrayBuffer(1))
    const first = { size: 120 * 1024 * 1024, type: 'application/pdf', arrayBuffer: firstBytes } as unknown as Blob
    const excess = { size: 100 * 1024 * 1024, type: 'application/pdf', arrayBuffer: excessBytes } as unknown as Blob
    const read = vi.fn(async (key: string) => key === 'history:first' ? first : excess)
    await expect(buildFullBackup(state, null, ['history:first', 'history:excess'], read, { audio })).rejects.toThrow('200 MB')
    expect(firstBytes).toHaveBeenCalledTimes(1)
    expect(excessBytes).not.toHaveBeenCalled()
  })

  it.each([false, true])('mantiene inclusiva la soglia di 200 MB con audio=%s', async (audio) => {
    const arrayBuffer = vi.fn(async () => Uint8Array.of(7).buffer)
    const edge = { size: 200 * 1024 * 1024, type: 'application/pdf', arrayBuffer } as unknown as Blob
    const backup = await buildFullBackup(state, null, ['history:edge'], async () => edge, { audio })
    expect(arrayBuffer).toHaveBeenCalledTimes(1)
    expect(backup.files).toHaveLength(1)
    expect(backup.files[0]).toMatchObject({ key: 'history:edge', data: 'Bw==' })
  })
})
