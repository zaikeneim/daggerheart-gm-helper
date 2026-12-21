import { useEffect, useState } from 'react'
import type { PlayerScreenSettings } from '../types.ts'
import { MAP_POINTER_MS, visibleMapPointer } from '../rules/mapPointer.ts'
import { t } from '../i18n/i18n.ts'

/** Una nuova identità monta un nuovo orologio (key del chiamante); nessuna scrittura nello store. */
export function MapPointerMarker({ settings, mapKey }: { settings: PlayerScreenSettings; mapKey: string | null }) {
  const [now, setNow] = useState(() => Date.now())
  const expiresAt = settings.mapPointer?.expiresAt
  useEffect(() => {
    if (!Number.isFinite(expiresAt)) return
    const remaining = expiresAt! - Date.now()
    if (remaining <= 0 || remaining > MAP_POINTER_MS) return
    const timer = window.setTimeout(() => setNow(Date.now()), remaining + 1)
    return () => window.clearTimeout(timer)
  }, [expiresAt])
  const pointer = visibleMapPointer(settings, mapKey, now)
  return pointer ? <span className="map-pointer" role="img" aria-label={t('Puntatore del GM')} style={{ left: `${pointer.x}%`, top: `${pointer.y}%` }} /> : null
}
