import { useEffect, useState } from 'react'
import { EnvironmentActionDialog } from '../../../components/adventure/EnvironmentActionDialog.tsx'
import { loadAdventure } from '../../../storage/adventureStore.ts'
import { useStore } from '../../../store/useStore.ts'
import type { EnvironmentTemplate } from '../../../types.ts'
import { t } from '../../../i18n/i18n.ts'
import { useTableUi } from '../actions/tableUi.ts'
import type { SavedResolution, TableAction } from '../actions/types.ts'
import { EnvironmentReceipt } from './EnvironmentReceipt.tsx'

/** Cerca la fonte locale; il comando ambientale ricontrolla fonte e persistenza prima dei costi. */
export function EnvironmentAction({ action, environmentId, featureIndex, onReceipt }: { action: TableAction; environmentId: string; featureIndex: number; onReceipt: (receipt: SavedResolution) => void }) {
  const current = useStore((state) => state.combat?.environment?.id === environmentId ? state.combat.environment : state.environments.find((entry) => entry.id === environmentId))
  const [loaded, setLoaded] = useState<EnvironmentTemplate | null>(null)
  const [problem, setProblem] = useState('')
  const receipt = useTableUi((state) => state.receipt)
  useEffect(() => {
    if (current) return
    let active = true
    const state = useStore.getState()
    const ids = [...new Set([...(state.campaign.adventures ?? []).map((entry) => entry.adventureId), ...state.adventureLibrary.map((entry) => entry.id)])]
    void Promise.all(ids.map(loadAdventure)).then((documents) => {
      if (!active) return
      const sources = documents.flatMap((document) => document?.bestiary?.environments.filter((entry) => entry.id === environmentId) ?? [])
      if (!sources.length || sources.some((entry) => JSON.stringify(entry) !== JSON.stringify(sources[0]))) setProblem(t('Caratteristica non più disponibile.'))
      else setLoaded(sources[0])
    }).catch(() => { if (active) setProblem(t('Fonte dell’ambiente non leggibile: nessun costo applicato.')) })
    return () => { active = false }
  }, [current, environmentId])
  if (receipt?.resolutionKind === 'environment-effect') return <EnvironmentReceipt receipt={receipt} />
  const environment = current ?? loaded
  if (problem) return <p role="alert">{problem}</p>
  if (!environment) return <p role="status">{t('Apertura mossa ambientale…')}</p>
  const feature = environment.features[featureIndex]
  if (!feature || feature.kind === 'Passive') return <p role="alert">{t('Caratteristica non più disponibile.')}</p>
  return <EnvironmentActionDialog environment={environment} featureIndex={featureIndex} inline eventId={action.id} onClose={() => useTableUi.setState({ suspended: true })} onApplied={() => onReceipt({
    resolutionKind: 'environment-effect', eventId: `environment:${action.id}`, campaignId: action.campaignId, combatId: action.combatId,
    total: 0, outcome: t('Mossa ambientale applicata: {name}', { name: feature.name }), melee: false, hit: false, special: false, applied: true,
  })} />
}
