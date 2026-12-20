/** Estrae un solo membro OOXML senza aprire percorsi dal file né decomprimere allegati. */
export async function readDocx(data: ArrayBuffer, maxBytes: number): Promise<string> {
  const zip = new DataView(data)
  let end = zip.byteLength - 22
  const floor = Math.max(0, end - 65_535)
  while (end >= floor && !(zip.getUint32(end, true) === 0x06054b50 && end + 22 + zip.getUint16(end + 20, true) === zip.byteLength)) end--
  if (end < floor || zip.getUint16(end + 4, true) || zip.getUint16(end + 6, true)) throw Error('Archivio DOCX non supportato.')
  const entries = zip.getUint16(end + 10, true)
  let member = zip.getUint32(end + 16, true)
  const central = member
  if (member + zip.getUint32(end + 12, true) > end || entries > 10_000) throw Error('Indice DOCX non valido.')
  for (let i = 0; i < entries; i++) {
    if (member + 46 > end || zip.getUint32(member, true) !== 0x02014b50) throw Error('Indice DOCX non valido.')
    const nameSize = zip.getUint16(member + 28, true)
    const next = member + 46 + nameSize + zip.getUint16(member + 30, true) + zip.getUint16(member + 32, true)
    if (next > end) throw Error('Indice DOCX non valido.')
    const name = new TextDecoder().decode(new Uint8Array(data, member + 46, nameSize))
    if (name !== 'word/document.xml') { member = next; continue }
    const packed = zip.getUint32(member + 20, true)
    const unpacked = zip.getUint32(member + 24, true)
    const start = zip.getUint32(member + 42, true)
    const method = zip.getUint16(member + 10, true)
    if (unpacked > maxBytes || zip.getUint16(member + 8, true) & 1 || start + 30 > central || zip.getUint32(start, true) !== 0x04034b50) throw Error('Documento DOCX troppo grande, protetto o non valido.')
    const payload = start + 30 + zip.getUint16(start + 26, true) + zip.getUint16(start + 28, true)
    if (payload + packed > central || ![0, 8].includes(method)) throw Error('Compressione DOCX non supportata.')
    const bytes = new Uint8Array(data, payload, packed)
    if (!method) {
      if (packed !== unpacked) throw Error('Documento DOCX incompleto.')
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    }
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
    const decoder = new TextDecoder('utf-8', { fatal: true })
    let output = ''
    let size = 0
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > maxBytes || size > unpacked) throw Error('Documento DOCX oltre i limiti di estrazione.')
        output += decoder.decode(value, { stream: true })
      }
      if (size !== unpacked) throw Error('Documento DOCX incompleto.')
      return output + decoder.decode()
    } finally {
      await reader.cancel().catch(() => undefined)
    }
  }
  throw Error('Il DOCX non contiene il documento principale.')
}
