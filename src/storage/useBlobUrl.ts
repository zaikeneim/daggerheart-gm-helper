import { useEffect, useState } from 'react'
import { getBlob } from './blobStore.ts'

type BlobUrl = { url: string | null; missing: boolean; mime: string | null; size: number | null }
const emptyBlobUrl: BlobUrl = { url: null, missing: false, mime: null, size: null }

/** Carica un'immagine dall'archivio locale e restituisce un URL utilizzabile in <img> */
export function useBlobUrl(key: string | null): BlobUrl {
  const [state, setState] = useState<{ key: string | null; file: BlobUrl }>({ key: null, file: emptyBlobUrl })
  useEffect(() => {
    if (!key) return
    let url: string | null = null
    let cancelled = false
    getBlob(key)
      .then((blob) => {
        if (cancelled) return
        url = blob ? URL.createObjectURL(blob) : null
        setState({ key, file: { url, missing: !blob, mime: blob?.type ?? null, size: blob?.size ?? null } })
      })
      .catch(() => !cancelled && setState({ key, file: { ...emptyBlobUrl, missing: true } }))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [key])
  return state.key === key && key ? state.file : emptyBlobUrl
}
