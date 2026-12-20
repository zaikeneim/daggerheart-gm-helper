import { describe, expect, it } from 'vitest'
import { pcStats } from '../rules/equipment.ts'
import { pcToChatText, pcToMarkdown } from '../rules/pcMarkdown.ts'
import { newPc } from '../store/useStore.ts'
import type { PC } from '../types.ts'
import { markdownToBlocks } from './adventure/markdown.ts'
import { labelledSheetsInPages, pcsFromBlocks, sheetsInBlocks } from './pcDocuments.ts'

const noLib = { domainCards: [], weapons: [], armors: [] }

// dati inventati: nessun testo del manuale
function hero(): PC {
  const base = newPc()
  return {
    ...base,
    name: 'Aria Ventolesta',
    pronouns: 'lei',
    classId: 'warrior',
    subclass: 'Chiamata del Coraggio',
    ancestry: 'Umano',
    community: 'Marittima',
    level: 3,
    proficiency: 2,
    traits: { agility: 2, strength: 1, finesse: 1, instinct: 0, presence: 0, knowledge: -1 },
    hpMax: 7,
    stressMax: 7,
    hope: 3,
    experiences: [
      { name: 'Cartografa di rovine', bonus: 2 },
      { name: 'Veterana del porto', bonus: 3 },
    ],
    primaryWeapon: { id: 'w1', name: 'Spada di prova', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd10+3', damageType: 'phy', burden: 2, feature: 'PREGIO_ARMA_IMPORTATA', source: 'import' },
    secondaryWeapon: { id: 'w2', name: 'Pugnale da lancio', category: 'secondary', tier: 1, trait: 'Finesse', range: 'Close', damage: 'd6+1', damageType: 'phy', burden: 1, feature: '', source: 'custom' },
    armor: { id: 'a1', name: 'Maglia di prova', tier: 1, baseMajor: 7, baseSevere: 15, baseScore: 4, feature: '', source: 'custom' },
    items: [{ id: 'i1', kind: 'item', name: 'Corda', text: '15 metri', quantity: 1 }],
    gold: { handfuls: 3, bags: 1, chests: 0 },
    domainCards: [
      { id: 'c1', card: { id: 'k1', name: 'Lama rovente', domain: 'Blade', level: 1, type: 'Ability', recallCost: 1, text: 'TESTO_CARTA_IMPORTATA', source: 'import' }, inLoadout: true, exhausted: false, tokens: 0 },
      { id: 'c2', card: { id: 'k2', name: 'Osso ricucito', domain: 'Bone', level: 2, type: 'Spell', recallCost: 2, text: 'Una carta scritta dal GM.', source: 'custom' }, inLoadout: false, exhausted: false, tokens: 0 },
    ],
    hooks: 'Cerca la sorella scomparsa',
    notes: 'Ha un debito con il Sindacato.',
  }
}

describe('scheda in Markdown', () => {
  it('esportata e reimportata ritrova i campi principali', () => {
    const pc = hero()
    const md = pcToMarkdown(pc, { shareable: false, includeNotes: true })
    const [read] = pcsFromBlocks(markdownToBlocks(md), 'document', noLib, 'aria.md')
    const back = read.pc
    expect(back).toMatchObject({ name: pc.name, pronouns: 'lei', classId: 'warrior', subclass: 'Chiamata del Coraggio', ancestry: 'Umano', community: 'Marittima', level: 3, proficiency: 2, hpMax: 7, stressMax: 7, hope: 3 })
    expect(back.traits).toEqual(pc.traits)
    const [a, b] = [pcStats(pc), pcStats(back)]
    expect([b.evasion, b.major, b.severe, b.armorScore]).toEqual([a.evasion, a.major, a.severe, a.armorScore])
    expect(back.experiences).toEqual(pc.experiences)
    expect(back.primaryWeapon).toMatchObject({ name: 'Spada di prova', trait: 'Strength', range: 'Melee', damage: 'd10+3', damageType: 'phy', burden: 2 })
    expect(back.secondaryWeapon).toMatchObject({ name: 'Pugnale da lancio', trait: 'Finesse', range: 'Close', damage: 'd6+1' })
    expect(back.armor).toMatchObject({ name: 'Maglia di prova', baseScore: 4 })
    expect(back.domainCards.map((d) => [d.card.name, d.card.domain, d.card.level, d.card.type, d.card.recallCost, d.inLoadout])).toEqual([
      ['Lama rovente', 'Blade', 1, 'Ability', 1, true],
      ['Osso ricucito', 'Bone', 2, 'Spell', 2, false],
    ])
    expect(back.domainCards[1].card.text).toBe('Una carta scritta dal GM.')
    expect(back.items[0]).toMatchObject({ name: 'Corda', text: '15 metri' })
    expect(back.gold).toMatchObject({ handfuls: 3, bags: 1 })
    expect(back.hooks).toContain('Cerca la sorella scomparsa')
    expect(back.notes).toContain('Ha un debito con il Sindacato.')
    expect(back.notes).toMatch(/^Scheda importata da «aria\.md»/)
  })

  it('una modifica fatta a mano nel file arriva nella scheda', () => {
    const md = pcToMarkdown(hero(), { shareable: false, includeNotes: false }).replace('Pugnale da lancio: Astuzia, Ravvicinata, d6+1 fisici', 'Balestra leggera: Astuzia, Lontana, d8+2 fisici')
    const [read] = pcsFromBlocks(markdownToBlocks(md), 'document', noLib, 'aria.md')
    expect(read.pc.secondaryWeapon).toMatchObject({ name: 'Balestra leggera', range: 'Far', damage: 'd8+2' })
  })

  it('la versione da condividere non contiene i testi del manuale né le note', () => {
    const md = pcToMarkdown(hero(), { shareable: true, includeNotes: false })
    expect(md).not.toContain('TESTO_CARTA_IMPORTATA')
    expect(md).not.toContain('PREGIO_ARMA_IMPORTATA')
    expect(md).not.toContain('Sindacato')
    expect(md).toContain('Una carta scritta dal GM.')
    expect(md).toContain('Lama rovente')
  })

  it('in un documento con più schede conta la sezione dei pregenerati', () => {
    const two = [pcToMarkdown(hero(), { shareable: false, includeNotes: false }), pcToMarkdown({ ...hero(), name: 'Bruno Pietrafonda' }, { shareable: false, includeNotes: false })]
      .map((md) => md.replace(/^# /gm, '## ').replace(/^## (Scheda|Carte|Agganci|Note)$/gm, '### $1'))
      .join('\n')
    const doc = `# La torre\n\nIntroduzione.\n\n# Personaggi pregenerati\n\n${two}\n# Appendice\n\n## Voci\n\nAltro testo.\n`
    expect(sheetsInBlocks(markdownToBlocks(doc)).map((p) => p.name)).toEqual(['Aria Ventolesta', 'Bruno Pietrafonda'])
  })

  it('un documento senza schede non produce personaggi', () => {
    expect(sheetsInBlocks(markdownToBlocks('# Appunti\n\nSolo testo.\n\n## Altro\n\nNiente tabelle.'))).toEqual([])
  })

  it('legge campi espliciti senza tabella o sottotitolo Scheda, conservando le note', () => {
    const md = '# Aria\nClasse: Bardo\nSottoclasse: Scuola delle Storie\nAscendenza: Elfo\nComunità: Forestale\nLivello: 3\nAgilità: +2\nForza: −1\nAstuzia: +1\nEvasione: 12\nSoglie: 9 / 18\nSegreto: Una nota inventata.'
    const [p] = sheetsInBlocks(markdownToBlocks(md))
    expect(p).toMatchObject({ name: 'Aria', classId: 'bard', subclass: 'Scuola delle Storie', ancestry: 'Elfo', community: 'Forestale', level: 3, evasion: 12, thresholds: { major: 9, severe: 18 }, traits: { agility: 2, strength: -1, finesse: 1 } })
    expect(p.intro).toContain('Segreto: Una nota inventata.')
  })

  it('separa schede PDF etichettate, anche con etichetta e valore in frammenti diversi', () => {
    const page = (name: string, className: string) => ['Nome:', name, `Classe: ${className}`, 'Agilità: +2', 'Forza: -1', 'Astuzia: +1', 'Competenza: 2', 'PF: 7', 'Stress: 6']
      .map((text, i) => ({ text, x: i === 1 ? 130 : 30, y: i <= 1 ? 30 : i * 20 }))
    const sheets = labelledSheetsInPages([page('Aria', 'Bardo'), page('Bruno', 'Guerriero')])
    expect(sheets.map((p) => [p.name, p.classId, p.hp, p.proficiency])).toEqual([['Aria', 'bard', 7, 2], ['Bruno', 'warrior', 7, 2]])
    expect(sheets[0].traits).toEqual({ agility: 2, strength: -1, finesse: 1 })
    expect(labelledSheetsInPages([[{ x: 30, y: 30, text: 'Nome: Solo un appunto' }]])).toEqual([])
  })

  it('il testo per la chat riassume difese e armi', () => {
    const text = pcToChatText(hero())
    expect(text).toContain('Aria Ventolesta — Guerriero (Chiamata del Coraggio), livello 3')
    expect(text).toContain('Spada di prova')
    expect(text).toMatch(/Evasione \d+ · Armatura \d+/)
  })
})
