import { emptyCampaign } from '../rules/campaign.ts'
import { ANCESTRY_NAMES, COMMUNITY_NAMES, SUBCLASS_EN_TO_IT } from '../rules/constants.ts'
import { uid, starterArmor, newPc, STORE_VERSION } from './core.ts'
import type { Armor, Campaign, CampaignIndexEntry, PC } from '../types.ts'
import { resolveUmbraDeparture } from '../rules/umbraDeparture.ts'

/**
 * v1 → v2: armatura da campi sciolti a oggetto, armi da testo libero a note,
 * nuovi campi di equipaggiamento e carte dominio, nuove collezioni di compendio.
 */
export function migrateState(state: Record<string, unknown>, version: number): Record<string, unknown> {
  if (version >= STORE_VERSION) return state
  // v6 → v7: gli esiti definitivi dell’Umbra già raggiunti diventano espliciti.
  // Non deduce perdite di corpi da morti storiche: i gettoni di allora non sono ricostruibili.
  if (version === 6) {
    const campaign = state.campaign as Campaign | undefined
    if (!campaign?.frame || !Array.isArray(state.pcs)) return state
    let changed = false
    const pcs = (state.pcs as PC[]).map((pc) => {
      if (!pc || pc.permanentDeparture !== undefined) return pc
      const result = resolveUmbraDeparture(pc, campaign)
      if (!result.departure) return pc
      changed = true
      return { ...pc, permanentDeparture: result.departure, hope: 0 }
    })
    return changed ? { ...state, pcs } : state
  }
  // v5 → v6: aggiunge activeCampaignId e campaignIndex se mancanti
  if (version === 5) {
    const activeCampaignId = (state.activeCampaignId as string) || uid('camp')
    const camp = (state.campaign as Partial<Campaign> | undefined) ?? emptyCampaign()
    const session = typeof state.session === 'number' ? state.session : 1
    const pcs = Array.isArray(state.pcs) ? state.pcs : []
    const existingIndex = Array.isArray(state.campaignIndex) ? (state.campaignIndex as CampaignIndexEntry[]) : []
    const campaignIndex =
      existingIndex.length > 0
        ? existingIndex
        : [
            {
              id: activeCampaignId,
              name: camp.name || 'La mia campagna',
              updatedAt: Date.now(),
              session,
              pcCount: pcs.length,
            },
          ]
    return migrateState({
      ...state,
      activeCampaignId,
      campaignIndex,
    }, 6)
  }
  // v4 → v5: aggiunge history a campaign se mancante
  if (version === 4) {
    const campaign = (state.campaign as Partial<Campaign> | undefined) ?? emptyCampaign()
    const updated = {
      ...state,
      campaign: {
        ...campaign,
        history: Array.isArray(campaign.history) ? campaign.history : [],
      },
    }
    return migrateState(updated, 5)
  }
  // v3 → v4: sottoclassi, origini e comunità con i nomi dell'edizione italiana
  if (version === 3) {
    const pcs = state.pcs as PC[] | undefined
    const updated = pcs?.length ? { ...state, pcs: pcs.map(italianNames) } : state
    return migrateState(updated, 4)
  }
  // v2 → v3: campaign frame e campagna
  if (version === 2) return migrateState({ campaignFrames: [], campaign: emptyCampaign(), ...state }, 3)
  type LegacyPc = Partial<PC> & { armorName?: string; armorBaseMajor?: number; armorBaseSevere?: number; armorScore?: number; weapons?: string }
  const pcs = ((state.pcs as LegacyPc[] | undefined) ?? []).map((old) => {
    const { armorName, armorBaseMajor, armorBaseSevere, armorScore, weapons, ...pc } = old
    const armor: Armor | null =
      pc.armor !== undefined
        ? pc.armor
        : (armorScore ?? 0) > 0 || armorName
          ? { ...starterArmor(), name: armorName || 'Armatura', baseMajor: armorBaseMajor ?? 5, baseSevere: armorBaseSevere ?? 11, baseScore: armorScore ?? 0 }
          : null
    return {
      ...newPc(),
      ...pc,
      coreRules: pc.coreRules ?? 'manual',
      armor,
      notes: weapons ? `${pc.notes ? pc.notes + '\n' : ''}Armi: ${weapons}` : (pc.notes ?? ''),
    } as PC
  })
  return migrateState({ domainCards: [], weapons: [], armors: [], loot: [], campaignFrames: [], campaign: emptyCampaign(), ...state, pcs }, 3)
}

const ANCESTRY_EN_TO_IT = Object.fromEntries(ANCESTRY_NAMES.map(([it, en]) => [en, it]))
const COMMUNITY_EN_TO_IT = Object.fromEntries(COMMUNITY_NAMES.map(([it, en]) => [en, it]))

function italianNames(pc: PC): PC {
  return {
    ...pc,
    subclass: SUBCLASS_EN_TO_IT[pc.subclass] ?? pc.subclass,
    ancestry: ANCESTRY_EN_TO_IT[pc.ancestry] ?? pc.ancestry,
    community: COMMUNITY_EN_TO_IT[pc.community] ?? pc.community,
  }
}
