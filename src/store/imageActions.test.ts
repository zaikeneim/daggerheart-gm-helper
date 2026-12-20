import { beforeEach, expect, it, vi } from 'vitest'
import { savePortraitImage } from './imageActions.ts'

const { putBlob } = vi.hoisted(() => ({ putBlob: vi.fn(async () => undefined) }))
vi.mock('../storage/blobStore.ts', () => ({ putBlob, deleteBlob: vi.fn() }))
vi.mock('../storage/storageInfo.ts', () => ({ requestPersistOnce: vi.fn(async () => undefined) }))

beforeEach(() => putBlob.mockClear())

it('salva un ritratto locale e rifiuta formati o dimensioni non adatti', async () => {
  const image = new Blob(['inventato'], { type: 'image/png' })
  const key = await savePortraitImage(image)
  expect(key).toMatch(/^portrait:/)
  expect(putBlob).toHaveBeenCalledWith(key, image)
  await expect(savePortraitImage(new Blob(['no'], { type: 'text/html' }))).rejects.toThrow('JPG')
  await expect(savePortraitImage(new Blob([new Uint8Array(15 * 1024 * 1024 + 1)], { type: 'image/png' }))).rejects.toThrow('15 MB')
})
