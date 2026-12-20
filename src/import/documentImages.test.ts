import { describe, expect, it } from 'vitest'
import { docxImageEntries } from './documentImages.ts'

function zipWithEntries(names: string[]): Uint8Array {
  const encoder = new TextEncoder()
  const files = names.map((name) => encoder.encode(name))
  const size = files.reduce((total, name) => total + 46 + name.length, 0) + 22
  const bytes = new Uint8Array(size)
  const view = new DataView(bytes.buffer)
  let offset = 0
  for (const name of files) {
    view.setUint32(offset, 0x02014b50, true)
    view.setUint16(offset + 28, name.length, true)
    bytes.set(name, offset + 46)
    offset += 46 + name.length
  }
  view.setUint32(offset, 0x06054b50, true)
  view.setUint16(offset + 10, files.length, true)
  view.setUint32(offset + 16, 0, true)
  return bytes
}

describe('docxImageEntries', () => {
  it('keeps browser-decodable media from Word documents', () => {
    expect(docxImageEntries(zipWithEntries(['word/media/photo.jpeg', 'word/media/map.png', 'word/media/vector.emf', 'word/document.xml']))).toEqual(['photo.jpeg', 'map.png'])
  })
})
