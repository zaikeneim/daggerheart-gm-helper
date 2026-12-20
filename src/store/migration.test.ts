import { describe, expect, it } from 'vitest'
import { migrateState, useStore } from './useStore.ts'

describe('migrazione dati v1 → v2', () => {
  it('converte armatura e armi del vecchio formato', () => {
    const legacy = {
      pcs: [{ id: 'a', name: 'Tabitha', level: 2, armorName: 'Cotta', armorBaseMajor: 7, armorBaseSevere: 15, armorScore: 4, weapons: 'Spada lunga d8+3', notes: '' }],
      adversaries: [],
    }
    const out = migrateState(legacy, 1) as { pcs: Record<string, unknown>[]; domainCards: unknown[]; loot: unknown[]; campaign: unknown }
    const pc = out.pcs[0]
    expect(pc.armor).toMatchObject({ name: 'Cotta', baseMajor: 7, baseSevere: 15, baseScore: 4 })
    expect(pc.notes).toBe('Armi: Spada lunga d8+3')
    expect(pc).not.toHaveProperty('armorScore')
    expect(pc.domainCards).toEqual([])
    expect(pc.gold).toBeDefined()
    expect(out.domainCards).toEqual([])
    expect(out.loot).toEqual([])
    expect(out.campaign).toBeDefined()
  })

  it('v2 → v3 aggiunge frame e campagna senza toccare il resto', () => {
    const out = migrateState({ pcs: [{ id: 'a' }], domainCards: [{ id: 'x' }] }, 2) as Record<string, unknown>
    expect(out.domainCards).toEqual([{ id: 'x' }])
    expect(out.campaignFrames).toEqual([])
    expect(out.campaign).toMatchObject({ frame: null, trackers: [] })
  })

  it('v3 → v4: sottoclassi, origini e comunità con i nomi italiani', () => {
    const out = migrateState({ pcs: [{ id: 'a', subclass: 'Syndicate', ancestry: 'Dwarf', community: 'Orderborne' }, { id: 'b', subclass: 'Mia', ancestry: 'Umano', community: 'X' }] }, 3) as {
      pcs: Record<string, unknown>[]
    }
    expect(out.pcs[0]).toMatchObject({ subclass: 'Ladro', ancestry: 'Nano', community: 'Austera' })
    expect(out.pcs[1]).toMatchObject({ subclass: 'Mia', ancestry: 'Umano', community: 'X' })
  })

  it('v4 → v5 aggiunge history a campaign se mancante e mantiene i dati', () => {
    const v4 = {
      campaign: {
        name: 'Campagna Antica',
        notes: 'Segreti e trame',
        factions: [{ id: 'f1', name: 'Gilda' }],
      },
      notes: 'Note sessione',
      log: [{ id: 'l1', ts: 1000, kind: 'note', text: 'Inizio' }],
    }
    const out = migrateState(v4, 4) as { campaign: { name: string; notes: string; history: unknown[]; factions: unknown[] }; notes: string; log: unknown[] }
    expect(out.campaign.name).toBe('Campagna Antica')
    expect(out.campaign.notes).toBe('Segreti e trame')
    expect(out.campaign.factions).toEqual([{ id: 'f1', name: 'Gilda' }])
    expect(out.campaign.history).toEqual([])
    expect(out.notes).toBe('Note sessione')
    expect(out.log).toHaveLength(1)
  })

  it('v4 → v5 mantiene lo storico se già presente', () => {
    const existingEntry = { id: 'h1', session: 1, title: 'Intro', playerRecap: 'Recap', gmNotes: 'GM', createdAt: 1, updatedAt: 1 }
    const state = {
      campaign: {
        name: 'Campagna',
        history: [existingEntry],
      },
    }
    const out = migrateState(state, 4) as { campaign: { history: typeof existingEntry[] } }
    expect(out.campaign.history).toEqual([existingEntry])
  })

  it('v5 → v6 genera activeCampaignId e campaignIndex per la campagna esistente', () => {
    const v5 = {
      pcs: [{ id: 'pc-1' }],
      session: 4,
      campaign: {
        name: 'Campagna Principale',
        history: [],
      },
    }
    const out = migrateState(v5, 5) as { activeCampaignId: string; campaignIndex: { id: string; name: string; session: number; pcCount: number }[] }
    expect(out.activeCampaignId).toBeDefined()
    expect(out.campaignIndex).toHaveLength(1)
    expect(out.campaignIndex[0]).toMatchObject({
      id: out.activeCampaignId,
      name: 'Campagna Principale',
      session: 4,
      pcCount: 1,
    })
  })

  it('lascia invariati i dati già aggiornati (v6)', () => {
    const state = { pcs: [], domainCards: [{ id: 'x' }], campaign: { history: [] }, activeCampaignId: 'c1', campaignIndex: [{ id: 'c1' }] }
    expect(migrateState(state, 6)).toBe(state)
  })

  it('importBackup con backup v4 inizializza lo storico mantenendo note e log', () => {
    const v4Backup = {
      version: 4,
      pcs: [],
      fear: 2,
      session: 3,
      adversaries: [],
      environments: [],
      domainCards: [],
      weapons: [],
      armors: [],
      loot: [],
      campaignFrames: [],
      encounters: [],
      campaign: {
        name: 'Importata v4',
        frame: null,
        sessionZero: { concept: '', aim: '', tones: [], subject: '', lines: [], veils: [], tools: [], answers: {}, notes: '' },
        mapKey: null,
        pins: [],
        trackers: [],
        factions: [],
        relations: {},
        tables: [],
        notes: 'Note campagna v4',
      },
      combat: null,
      countdowns: [],
      log: [{ id: 'log-1', ts: 1234, kind: 'note' as const, text: 'Test log' }],
      notes: 'Note sessione v4',
      settings: { massiveDamage: false },
    }

    useStore.getState().importBackup(v4Backup as any)
    const current = useStore.getState()
    expect(current.campaign.name).toBe('Importata v4')
    expect(current.campaign.history).toEqual([])
    expect(current.notes).toBe('Note sessione v4')
    expect(current.log).toEqual([{ id: 'log-1', ts: 1234, kind: 'note', text: 'Test log' }])
  })
})
