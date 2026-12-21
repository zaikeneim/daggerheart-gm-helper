export type ActorRef = { kind: 'pc' | 'enemy'; id: string }
export type PcRollPreset = { pcId: string; kind: 'attack' | 'action' | 'reaction' | 'spell'; weaponSlot?: 'primary' | 'secondary' | 'beastform' | 'companion' | 'brawler' | 'spirit'; targetId?: string; requestId?: string }

export type ActionIntent =
  | { kind: 'pc-roll'; preset: PcRollPreset }
  | { kind: 'pc-abilities'; actorId: string; cardId?: string }
  | { kind: 'enemy-attack'; actorId: string; featureIndex?: number }
  | { kind: 'enemy-feature'; actorId: string; featureIndex: number }
  | { kind: 'free-roll' }
  | { kind: 'player-request'; pcId?: string; requestId?: string }
  | { kind: 'environment-action'; environmentId: string; featureIndex: number }

export interface TableAction {
  id: string
  campaignId: string
  combatId?: string
  intent: ActionIntent
}

export interface PcDamageContext {
  eventId: string
  campaignId: string
  combatId: string
  actorId: string
  targetId: string
  amount: number
  damageType: string
  melee: boolean
}

/** Ricevuta locale riprendibile dopo un reload, senza duplicare lo stato della campagna. */
export interface SavedResolution {
  resolutionKind: 'pc-roll' | 'enemy-roll' | 'free-roll' | 'reported-roll' | 'effect' | 'environment-effect'
  eventId: string
  campaignId: string
  combatId?: string
  actorId?: string
  targetId?: string
  total: number
  outcome: string
  formula?: string
  damage?: number
  damageType?: string
  melee: boolean
  hit: boolean
  special: boolean
  applied: boolean
  enemyTargets?: { id: string; name: string; hit: boolean; evasion: number }[]
}
