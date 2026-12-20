import { adventurePcIds, togglePcInAdventure } from '../../rules/party.ts'
import { useStore } from '../../store/useStore.ts'
import type { CampaignAdventure } from '../../types.ts'

/**
 * Gruppo dell'avventura: quali PG della campagna la giocano. Quando l'avventura è in corso,
 * sessione, dadi, riposi, scontro e schermo giocatori usano solo loro.
 */
export function AdventureGroup({ link }: { link: CampaignAdventure }) {
  const pcs = useStore((s) => s.pcs)
  const { updateCampaignAdventure } = useStore.getState()
  if (pcs.length === 0) return null
  const ids = adventurePcIds(link, pcs)
  const inGroup = (id: string) => !ids || ids.includes(id)
  const all = pcs.map((p) => p.id)
  return (
    <section className="panel stack tight" aria-label={`Gruppo di ${link.title}`}>
      <div className="row between">
        <b>Gruppo dell’avventura</b>
        <small className="muted">{ids ? `${ids.length} di ${pcs.length} PG` : 'tutti i PG della campagna'}</small>
      </div>
      <div className="row tight" role="group" aria-label="PG che giocano l’avventura">
        {pcs.map((p) => (
          <button
            key={p.id}
            className={`small ${inGroup(p.id) ? 'active' : ''}`}
            aria-pressed={inGroup(p.id)}
            onClick={() => {
              // lo stato più recente: due clic ravvicinati non si annullano a vicenda
              const fresh = useStore.getState().campaign.adventures?.find((a) => a.adventureId === link.adventureId) ?? link
              updateCampaignAdventure(link.adventureId, { pcIds: togglePcInAdventure(fresh, p.id, all).pcIds })
            }}
          >
            {p.name || 'PG senza nome'}
          </button>
        ))}
        {ids && (
          <button className="small ghost" onClick={() => updateCampaignAdventure(link.adventureId, { pcIds: undefined })}>
            Tutti
          </button>
        )}
      </div>
      <small className="muted">
        {link.status === 'active'
          ? 'Avventura in corso: al tavolo (sessione, dadi, riposi, scontro, schermo giocatori, Paura iniziale) contano solo i PG scelti. Gli altri restano nella campagna.'
          : 'Conta quando l’avventura è «In corso».'}
      </small>
    </section>
  )
}
