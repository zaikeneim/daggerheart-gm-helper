import { useMemo } from 'react'
import { mentionTargets, type MentionTarget } from '../../rules/mentions.ts'
import { useStore } from '../../store/useStore.ts'

/** Cosa si può citare nella campagna attiva */
export function useMentionTargets(): MentionTarget[] {
  const pcs = useStore((s) => s.pcs)
  const npcs = useStore((s) => s.campaign.npcs)
  const pins = useStore((s) => s.campaign.pins)
  const adversaries = useStore((s) => s.adversaries)
  const encounters = useStore((s) => s.encounters)
  return useMemo(() => mentionTargets({ pcs, npcs, pins: pins.map((p) => ({ id: p.id, name: p.label })), adversaries, encounters }), [pcs, npcs, pins, adversaries, encounters])
}
