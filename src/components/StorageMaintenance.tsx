import { useEffect, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { blobSize, deleteBlob, getBlob, listBlobKeys } from '../storage/blobStore.ts'
import { allReferencedBlobKeys, referencedBlobKeys } from '../storage/blobRefs.ts'
import { categorize, estimate, findOrphans, isPersisted, requestPersist, type BlobCategory } from '../storage/storageInfo.ts'
import { persistedLength } from '../store/layeredStorage.ts'
import { PERSIST_KEY, useStore } from '../store/useStore.ts'
import { confirmDialog, notify } from './ui/dialogStore.ts'

const labels: Record<BlobCategory, string> = { customMap: 'Mappe caricate', bookMap: 'Mappe del manuale', handout: 'Immagini giocatori', transcript: 'Trascrizioni', adventure: 'Avventure', bookIndex: 'Indice manuale', printedCards: 'Carte stampabili', homebrewCards: 'Carte homebrew', audio: 'Audio dell’Atmosfera', other: 'Altri file' }
const format = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024).toLocaleString('it-IT')} KB` : `${(bytes / 1024 / 1024).toLocaleString('it-IT', { maximumFractionDigits: 1 })} MB`
/** localStorage ha un limite tipico di circa 5 milioni di caratteri: oltre l'80% conviene liberare spazio */
const APP_DATA_LIMIT = 5 * 1024 * 1024
const APP_DATA_WARNING = 0.8

export function StorageMaintenance() {
  // solo i campi che decidono quali file sono in uso: un clic sulla Paura non rilegge l'archivio
  const refState = useStore(
    // ritratti di PG e avversari e immagini delle carte homebrew: senza, risulterebbero file non collegati
    useShallow((s) => ({ campaign: s.campaign, campaignFrames: s.campaignFrames, playerScreen: s.playerScreen, campaignIndex: s.campaignIndex, adventureLibrary: s.adventureLibrary, audioTracks: s.audioTracks, pcs: s.pcs, adversaries: s.adversaries, domainCards: s.domainCards })),
  )
  const [keys, setKeys] = useState<string[]>([])
  const [refKeys, setRefKeys] = useState<Set<string> | null>(null)
  const [sizes, setSizes] = useState<Record<string, number>>({})
  const [quota, setQuota] = useState<{ usage: number; quota: number } | null>(null)
  const [protectedStorage, setProtectedStorage] = useState(false)
  const [appData, setAppData] = useState(0)
  const [reloads, setReloads] = useState(0)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const next = await listBlobKeys()
      if (cancelled) return
      const calculatedSizes = Object.fromEntries(await Promise.all(next.map(async (key) => [key, await blobSize(key)] as const)))
      const est = await estimate()
      const persisted = await isPersisted()
      const allRefs = await allReferencedBlobKeys(refState, getBlob)
      if (cancelled) return
      setKeys(next)
      setRefKeys(allRefs)
      setSizes(calculatedSizes)
      setQuota(est)
      setProtectedStorage(persisted)
      setAppData(persistedLength(PERSIST_KEY))
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [refState, reloads])

  const orphans = findOrphans(keys, refKeys ?? referencedBlobKeys(refState))
  const categories = keys.reduce<Record<BlobCategory, number>>((total, key) => ({ ...total, [categorize(key)]: (total[categorize(key)] ?? 0) + (sizes[key] ?? 0) }), {} as Record<BlobCategory, number>)
  const appDataFull = appData > APP_DATA_LIMIT * APP_DATA_WARNING

  async function removeOrphans() {
    const ok = await confirmDialog({
      title: `Eliminare ${orphans.length} file non collegati?`,
      message: 'Non sono usati da nessuna campagna. L’eliminazione è definitiva: prima conviene esportare un backup completo.',
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    await Promise.all(orphans.map(deleteBlob))
    notify(`${orphans.length} file eliminati.`, { kind: 'success' })
    setReloads((n) => n + 1)
  }

  return (
    <section className="panel stack">
      <h3>Archivio locale</h3>
      <small className="muted">
        {quota ? `Spazio usato: ${format(quota.usage)} su ~${format(quota.quota)} disponibili` : 'Spazio usato: non disponibile in questo browser'} · {protectedStorage ? 'Archivio protetto' : 'Archivio non protetto'}
      </small>
      <small className={appDataFull ? 'tag warn' : 'muted'}>
        Dati dell’app (personaggi, compendio, diario): {format(appData)} su circa {format(APP_DATA_LIMIT)}
        {appDataFull ? ' — quasi pieno: esporta un backup e alleggerisci il diario o il compendio.' : ''}
      </small>
      <div className="stack tight">
        {(Object.keys(labels) as BlobCategory[])
          .filter((c) => categories[c])
          .map((c) => (
            <small key={c}>
              {labels[c]}: {format(categories[c])}
            </small>
          ))}
      </div>
      <div className="row tight">
        <button className="small" onClick={() => void requestPersist().then(setProtectedStorage)}>
          Proteggi l’archivio dalla pulizia del browser
        </button>
        {orphans.length > 0 && (
          <button className="small danger" onClick={() => void removeOrphans()}>
            Elimina file non collegati ({orphans.length})
          </button>
        )}
      </div>
    </section>
  )
}
