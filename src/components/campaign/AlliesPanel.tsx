import { NO_NPCS } from '../../rules/npcs.ts'
import { useStore } from '../../store/useStore.ts'
import { NpcFeatureCard } from './NpcFeatureCard.tsx'

/** PNG alleati durante lo scontro: niente statistiche, solo il loro aiuto e le caratteristiche */
export function AlliesPanel() {
  const allies = useStore((s) => s.campaign.npcs ?? NO_NPCS).filter((n) => n.ally)
  if (allies.length === 0) return null
  return (
    <div className="panel stack tight">
      <h3>PNG alleati</h3>
      <small className="muted">Raccontane l’aiuto: il PG che lo sfrutta nella sua prossima azione ha vantaggio. Anche loro possono essere feriti o catturati.</small>
      {allies.map((npc) => (
        <div key={npc.id} className="stack tight">
          <span>
            <b>{npc.name || 'Alleato'}</b>
            {npc.motivation && <small className="muted"> — vuole {npc.motivation}</small>}
          </span>
          {npc.features.map((f) => (
            <NpcFeatureCard key={f.id} npc={npc} feature={f} />
          ))}
        </div>
      ))}
    </div>
  )
}
