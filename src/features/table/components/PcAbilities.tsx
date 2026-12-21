import { useStore } from '../../../store/useStore.ts'
import { ClassQuick } from '../../../components/pc/ClassQuick.tsx'
import { ExpansionQuick } from '../../../components/pc/ExpansionPanel.tsx'
import { CoreCardActionPanel } from '../../../components/pc/CoreCardActionPanel.tsx'
import { t } from '../../../i18n/i18n.ts'
import { useState } from 'react'
import { sanitizeCoreCardState } from '../../../rules/coreCardActions.ts'
import { isCoreCard } from '../../../rules/coreCardRules.ts'
import { ManualConsequences } from './ManualConsequences.tsx'
import { useTableUi } from '../actions/tableUi.ts'

/** Adapter dei controlli esistenti. La disponibilità delle azioni resta verificata dai rispettivi motori. */
export function PcAbilities({ actorId, cardId }: { actorId: string; cardId?: string }) {
  const pc = useStore((state) => state.pcs.find((candidate) => candidate.id === actorId))
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const receipt = useTableUi((state) => state.receipt)
  if (!pc) return null
  if (receipt?.resolutionKind === 'effect') return <section className="stack" aria-label={t('Abilità di {name}', { name: pc.name })}><h3>{pc.name} · {t('Abilità')}</h3><ManualConsequences /></section>
  const cards = pc.domainCards.filter((entry) => !entry.permanentVault && (!cardId || entry.id === cardId))
  const current = sanitizeCoreCardState(pc.coreCards, pc.id)
  const inProgress = new Set([...current.ongoing, ...current.summons].map((entry) => entry.cardId))
  const visible = (entry: typeof cards[number]) => (!query || `${entry.card.name} ${entry.card.domain}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    && (filter === 'all' || filter === 'equipped' && entry.inLoadout || filter === 'ongoing' && inProgress.has(entry.id) || filter === 'reaction' && (['counterspell', 'iSeeItComing', 'rapidRiposte'] as const).some((key) => isCoreCard(entry.card, key)))
  return <section className="stack" aria-label={t('Abilità di {name}', { name: pc.name })}>
    <h3>{pc.name} · {t('Abilità')}</h3>
    {!cardId && <>
      <details className="panel"><summary>{t('Classe, origini e capacità speciali')}</summary><ClassQuick pc={pc} /><ExpansionQuick pc={pc} /></details>
      <div className="row"><label>{t('Cerca nelle carte')}<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label>{t('Mostra carte')}<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">{t('Tutte le carte')}</option><option value="equipped">{t('In dotazione')}</option><option value="reaction">{t('Reazioni riconosciute')}</option><option value="ongoing">{t('Effetti in corso')}</option></select></label></div>
      <small>{t('I filtri delle carte usano identità e stato del motore. Costi e inneschi si verificano nel controllo guidato; per capacità personalizzate consulta Tutte le carte.')}</small>
      {!cards.some(visible) && <p role="status">{t('Nessuna carta corrispondente.')}</p>}
    </>}
    {cards.map((entry) => <details className="panel" key={entry.id} open={entry.id === cardId} hidden={!visible(entry)}>
      <summary>{entry.card.name} · {entry.inLoadout ? t('Dotazione') : t('Riserva')}{entry.exhausted ? ` · ${t('Usata')}` : ''}</summary>
      <p className="table-card-text">{entry.card.text || t('Nessun testo.')}</p>
      <CoreCardActionPanel pcId={pc.id} cardId={entry.id} inline />
      <small>{t('Le capacità senza un controllo guidato si risolvono al tavolo. Costi e trigger seguono la carta disponibile sul dispositivo.')}</small>
      {entry.inLoadout && <details><summary>{t('Risolvi al tavolo')}</summary><ManualConsequences ability={{ actorId: pc.id, cardId: entry.id }} /></details>}
    </details>)}
  </section>
}
