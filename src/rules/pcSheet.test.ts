import { describe, expect, it } from 'vitest'
import { newPc, STORE_VERSION } from '../store/useStore.ts'
import type { Armor, DomainCard, PC, Weapon } from '../types.ts'
import { buildSheetFile, cleanTableState, readSheetFile, relinkPc, SheetError, sheetConflict, sheetFileName, withFreshIds } from './pcSheet.ts'

// testi inventati: nessun contenuto del manuale nei test
const card: DomainCard = { id: 'imp~core~card-lama-rovente', name: 'Lama rovente', domain: 'Blade', level: 1, type: 'Ability', recallCost: 1, text: 'TESTO_CARTA_IMPORTATA', source: 'import' }
const homebrew: DomainCard = { id: 'custom-1', name: 'Canto della nebbia', domain: 'Grace', level: 1, type: 'Spell', recallCost: 0, text: 'Testo scritto dal GM', source: 'custom' }
const sword: Weapon = { id: 'imp~core~weapon-spada', name: 'Spada di prova', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd10+3', damageType: 'phy', burden: 2, feature: 'PREGIO_ARMA_IMPORTATA', source: 'import' }
const mail: Armor = { id: 'imp~core~armor-maglia', name: 'Maglia di prova', tier: 1, baseMajor: 7, baseSevere: 15, baseScore: 4, feature: 'PREGIO_ARMATURA_IMPORTATA', source: 'import' }

function hero(): PC {
  return {
    ...newPc(),
    id: 'pc-aria',
    name: 'Aria Ventolesta',
    level: 3,
    hpMax: 7,
    hpMarked: 3,
    stressMarked: 2,
    hope: 5,
    conditions: ['vulnerable'],
    notes: 'SEGRETO_DEL_GM',
    hooks: 'Cerca la sorella',
    primaryWeapon: sword,
    armor: mail,
    domainCards: [
      { id: 'pcc-1', card, inLoadout: true, exhausted: true, tokens: 2 },
      { id: 'pcc-2', card: homebrew, inLoadout: false, exhausted: false, tokens: 0 },
    ],
  }
}

function cursedHero(): PC {
  return {
    ...hero(),
    primaryWeapon: null, secondaryWeapon: null, inventoryWeapons: [], armor: null, armorMarked: 0, items: [],
    gold: { handfuls: 0, bags: 0, chests: 0, coins: 0 }, storedGold: { handfuls: 4, bags: 3, chests: 2, coins: 1 },
    hf: { curse: 'weredrake' },
    curseEquipment: {
      primaryWeapon: sword, secondaryWeapon: { ...sword, id: 'imp-secondaria', category: 'secondary', burden: 1 },
      inventoryWeapons: [{ ...sword, id: 'imp-zaino' }], armor: mail, armorMarked: 3,
      items: [{ id: 'bottino-a-terra', name: 'Bottino inventato', kind: 'item', quantity: 2, text: 'TESTO_BOTTINO_IMPORTATO' }],
      gold: { handfuls: 3, bags: 2, chests: 1, coins: 4 }, location: 'LUOGO_PRIVATO_DEL_GM',
    },
  }
}

const json = (x: unknown) => JSON.parse(JSON.stringify(x)) as unknown

describe('file di scheda', () => {
  it('la copia completa torna identica', () => {
    const pc = hero()
    const file = buildSheetFile([pc], { mode: 'complete', clean: false, includeNotes: true })
    expect(file.format).toBe('cuore-della-tavola/pc')
    expect(file.storeVersion).toBe(STORE_VERSION)
    const read = readSheetFile(json(file))
    expect(read.mode).toBe('complete')
    expect(read.pcs).toEqual([pc])
    expect(read.warnings).toEqual([])
  })

  it('la versione da condividere non contiene testi del manuale né note, ma tiene quelli del GM', () => {
    const file = buildSheetFile([hero()], { mode: 'shareable', clean: false, includeNotes: false })
    const text = JSON.stringify(file)
    for (const secret of ['TESTO_CARTA_IMPORTATA', 'PREGIO_ARMA_IMPORTATA', 'PREGIO_ARMATURA_IMPORTATA', 'SEGRETO_DEL_GM']) expect(text).not.toContain(secret)
    expect(text).toContain('Testo scritto dal GM')
    expect(file.stripped.sort()).toEqual([card.id, sword.id, mail.id].sort())
    // nomi e statistiche restano
    expect(file.pcs[0].domainCards[0].card.name).toBe('Lama rovente')
    expect(file.pcs[0].primaryWeapon?.damage).toBe('d10+3')
  })

  it.each([false, true])('la copia completa, pulita=%s, conserva oro e maledizione senza recuperare equipaggiamento', (clean) => {
    const pc = cursedHero()
    const file = buildSheetFile([pc], { mode: 'complete', clean, includeNotes: true })
    const imported = readSheetFile(json(file)).pcs[0]
    expect(imported).toMatchObject({ primaryWeapon: null, secondaryWeapon: null, inventoryWeapons: [], armor: null, items: [], gold: pc.gold, storedGold: pc.storedGold, hf: { curse: 'weredrake' } })
    expect(imported.curseEquipment).toEqual(pc.curseEquipment)
    expect(pc.curseEquipment?.location).toBe('LUOGO_PRIVATO_DEL_GM')
  })

  it.each([false, true])('la copia condivisibile, note=%s, ripulisce anche equipaggiamento e luogo lasciati a terra', (includeNotes) => {
    const pc = cursedHero()
    pc.items = [{ id: 'bottino-ordinario', name: 'Oggetto inventato', kind: 'consumable', quantity: 1, text: 'ALTRO_TESTO_BOTTINO_IMPORTATO' }]
    const file = buildSheetFile([pc], { mode: 'shareable', clean: false, includeNotes })
    const text = JSON.stringify(file)
    for (const secret of ['PREGIO_ARMA_IMPORTATA', 'PREGIO_ARMATURA_IMPORTATA', 'TESTO_BOTTINO_IMPORTATO', 'LUOGO_PRIVATO_DEL_GM']) expect(text).not.toContain(secret)
    expect(file.pcs[0].curseEquipment).toMatchObject({ location: 'Luogo da confermare', gold: pc.curseEquipment!.gold, items: [{ id: 'bottino-a-terra', text: '', quantity: 2 }] })
    expect(file.pcs[0].storedGold).toEqual(pc.storedGold)
    expect(file.pcs[0].items[0]).toMatchObject({ text: '', quantity: 1 })
    expect(file.stripped).toEqual(expect.arrayContaining(['imp-secondaria', 'imp-zaino', 'bottino-a-terra', 'bottino-ordinario']))
    expect(pc.curseEquipment?.items[0].text).toBe('TESTO_BOTTINO_IMPORTATO')
  })

  it('anche la copia completa senza note sostituisce il luogo privato con un promemoria valido', () => {
    const file = buildSheetFile([cursedHero()], { mode: 'complete', clean: false, includeNotes: false })
    expect(JSON.stringify(file)).not.toContain('LUOGO_PRIVATO_DEL_GM')
    expect(readSheetFile(json(file)).pcs[0].curseEquipment?.location).toBe('Luogo da confermare')
    expect(file.pcs[0].curseEquipment?.items[0].text).toBe('TESTO_BOTTINO_IMPORTATO')
  })

  it('ricollega armi e armatura lasciate a terra senza equipaggiarle o inventare testo per il bottino', () => {
    const file = buildSheetFile([cursedHero()], { mode: 'shareable', clean: false, includeNotes: false })
    const read = readSheetFile(json(file))
    const result = relinkPc(read.pcs[0], { domainCards: [card], weapons: [sword], armors: [mail] }, new Set(read.stripped))
    expect(result.restored).toBe(5)
    expect(result.missing).toEqual(['Bottino inventato'])
    expect(result.pc.primaryWeapon).toBeNull()
    expect(result.pc.armor).toBeNull()
    expect(result.pc.items).toEqual([])
    expect(result.pc.curseEquipment?.primaryWeapon?.feature).toBe(sword.feature)
    expect(result.pc.curseEquipment?.secondaryWeapon?.feature).toBe(sword.feature)
    expect(result.pc.curseEquipment?.inventoryWeapons[0].feature).toBe(sword.feature)
    expect(result.pc.curseEquipment?.armor?.feature).toBe(mail.feature)
    expect(result.pc.curseEquipment?.items[0].text).toBe('')
    expect(result.pc.curseEquipment?.location).toBe('Luogo da confermare')
    const missing = relinkPc(read.pcs[0], { domainCards: [], weapons: [], armors: [] }, new Set(read.stripped))
    expect(missing.missing).toHaveLength(6)
    expect(missing.pc.curseEquipment?.gold).toEqual(cursedHero().curseEquipment!.gold)
  })

  it('non esporta riferimenti a ritratti locali che un altro computer non potrebbe aprire', () => {
    const pc = { ...hero(), portraitKey: 'portrait:privato' }
    for (const mode of ['complete', 'shareable'] as const) {
      const file = buildSheetFile([pc], { mode, clean: false, includeNotes: true })
      expect(JSON.stringify(file)).not.toContain('portrait:privato')
      expect(readSheetFile(json(file)).pcs[0].portraitKey).toBeUndefined()
    }
  })

  it('reimportata, ritrova i testi nel compendio di chi importa (anche per statistiche)', () => {
    const file = buildSheetFile([hero()], { mode: 'shareable', clean: false, includeNotes: true })
    const read = readSheetFile(json(file))
    // compendio dell'altra edizione: stessa carta con lo stesso nome, arma e armatura con nomi diversi
    const lib = {
      domainCards: [{ ...card, id: 'imp~core~card-altro-id', text: 'Testo ritrovato' }],
      weapons: [{ ...sword, id: 'imp~core~weapon-longsword', name: 'Longsword', feature: 'Feature found' }],
      armors: [{ ...mail, id: 'imp~core~armor-chain', name: 'Chainmail', feature: 'Armor feature found' }],
    }
    const result = relinkPc(read.pcs[0], lib, new Set(read.stripped))
    expect(result.restored).toBe(3)
    expect(result.missing).toEqual([])
    expect(result.pc.domainCards[0].card.text).toBe('Testo ritrovato')
    expect(result.pc.primaryWeapon?.feature).toBe('Feature found')
    expect(result.pc.armor?.feature).toBe('Armor feature found')

    const empty = relinkPc(read.pcs[0], { domainCards: [], weapons: [], armors: [] }, new Set(read.stripped))
    expect(empty.restored).toBe(0)
    expect(empty.missing.sort()).toEqual(['Lama rovente', 'Maglia di prova', 'Spada di prova'])
  })

  it('la scheda pulita azzera lo stato al tavolo', () => {
    const clean = cleanTableState(hero())
    expect([clean.hpMarked, clean.stressMarked, clean.armorMarked, clean.hope]).toEqual([0, 0, 0, 2])
    expect(clean.conditions).toEqual([])
    expect(clean.domainCards[0]).toMatchObject({ exhausted: false, tokens: 0 })
    expect(clean.level).toBe(3)
  })

  it('migra i PG salvati da versioni vecchie', () => {
    const legacy = { id: 'pc-old', name: 'Veterano', classId: 'warrior', level: 2, armorName: 'Cuoio', armorScore: 3, armorBaseMajor: 6, armorBaseSevere: 13 }
    const read = readSheetFile({ format: 'cuore-della-tavola/pc', formatVersion: 1, storeVersion: 1, mode: 'complete', stripped: [], pcs: [legacy] })
    expect(read.pcs[0].armor).toMatchObject({ name: 'Cuoio', baseScore: 3, baseMajor: 6, baseSevere: 13 })
    expect(read.pcs[0].items).toEqual([])
  })

  it('rifiuta file estranei o troppo recenti e scarta i PG non validi', () => {
    expect(() => readSheetFile({ pcs: [] })).toThrow(SheetError)
    expect(() => readSheetFile({ format: 'cuore-della-tavola/pc', formatVersion: 99, pcs: [hero()] })).toThrow(/più recente/)
    expect(() => readSheetFile({ format: 'cuore-della-tavola/pc', formatVersion: 1, pcs: [] })).toThrow(/non contiene/)
    const read = readSheetFile(json({ format: 'cuore-della-tavola/pc', formatVersion: 1, storeVersion: STORE_VERSION, pcs: [hero(), { name: 'Strano', classId: 'pirata' }] }))
    expect(read.pcs).toHaveLength(1)
    expect(read.warnings[0]).toMatch(/classe sconosciuta/)
  })

  it('riporta i valori fuori scala entro i limiti del gioco', () => {
    const read = readSheetFile(json({ format: 'cuore-della-tavola/pc', formatVersion: 1, storeVersion: STORE_VERSION, pcs: [{ ...hero(), level: 42, hpMax: 99, hpMarked: 50, hope: -3 }] }))
    expect(read.pcs[0]).toMatchObject({ level: 10, hpMax: 12, hpMarked: 12, hope: 0 })
  })

  it('come copia riceve id nuovi; i conflitti si riconoscono per id e per nome', () => {
    const pc = hero()
    const fresh = withFreshIds(pc)
    expect(fresh.id).not.toBe(pc.id)
    expect(fresh.domainCards.map((d) => d.id)).not.toContain('pcc-1')
    expect(fresh.domainCards[0].card.id).toBe(card.id)
    expect(sheetConflict(pc, [pc]).sameId?.id).toBe(pc.id)
    expect(sheetConflict(fresh, [pc]).sameName?.id).toBe(pc.id)
    expect(sheetConflict(fresh, [pc]).sameId).toBeNull()
  })

  it('nomina i file in base ai PG e al tipo di copia', () => {
    expect(sheetFileName([hero()], 'complete')).toBe('aria-ventolesta.dhpc.json')
    expect(sheetFileName([hero(), hero()], 'shareable')).toBe('gruppo-2-pg.condivisibile.dhpc.json')
    expect(sheetFileName([hero()], 'complete', 'md')).toBe('aria-ventolesta.md')
  })
})
