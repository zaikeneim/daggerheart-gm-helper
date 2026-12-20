import { describe, expect, it } from 'vitest'
import { ADVENTURE_TEMPLATE_MD } from '../data/adventureTemplate.ts'
import { CAMPAIGN_TEMPLATE_MD } from '../data/campaignTemplate.ts'
import { locationTemplate, parseLocationMarkdown } from '../rules/locations.ts'
import { blocksToMarkdown, bundleCounts, gearFromEntries, looksLikeCampaign, parseCampaignBundle, partKind, splitCampaignParts } from './campaignBundle.ts'
import { markdownToBlocks } from './adventure/markdown.ts'
import { structureAdventure } from './adventure/structure.ts'
import { detectFile } from './detectFile.ts'

let n = 0
const makeId = (p: string) => `${p}-${++n}`

describe('campagna in un documento', () => {
  it('riconosce una campagna narrativa e conserva le crisi come sezioni consultabili', async () => {
    const md = [
      '# Le Isole — una storia aperta', 'Una campagna costruita dalle scelte del tavolo.',
      '## Sessione zero e personaggi', 'Quale isola proteggete?',
      '## Fazioni e progetti', '### I Battellieri', 'Descrizione estesa. '.repeat(100),
      '### Come negoziare', 'Lasciate ai giocatori la scelta dei termini.',
      '## Crisi: La diga', 'La diga è instabile.', '### I luoghi della crisi', 'Un ponte collega due sponde.',
      '#### Il ponte conteso', 'I personaggi possono trattare o cercare un guado.',
      '### Esiti aperti', '| Scelta | Conseguenza |', '|---|---|', '| Partire | Il mondo continua. |',
      '## Crisi: La tempesta', '### Pressioni disponibili', 'Nessuna soluzione obbligatoria.',
    ].join('\n\n')
    expect(looksLikeCampaign(md)).toBe(true)
    expect(await detectFile(new File([md], 'isole.md'))).toEqual({ kind: 'campaign', sure: true })
    const bundle = parseCampaignBundle(md, { fileName: 'isole.md', makeId, now: 0 })
    expect(bundle.name).toBe('Le Isole — una storia aperta')
    expect(bundle.adventures).toHaveLength(2)
    expect(bundle.notes).toContain('Descrizione estesa. '.repeat(100).trim())
    expect(bundle.factions.map((f) => f.name)).toEqual(['I Battellieri'])
    expect(bundle.notes).toContain('Lasciate ai giocatori la scelta dei termini.')
    const source = bundle.adventures[0]
    const draft = structureAdventure(markdownToBlocks(source.markdown), { fileName: 'isole.md', kind: 'markdown', sectionScenes: source.sectionScenes })
    expect(draft.adventure.title).toBe('La diga')
    expect(draft.adventure.appendix).toHaveLength(0)
    expect(draft.adventure.parts[0].scenes.map((s) => s.title)).toEqual(['I luoghi della crisi', 'Il ponte conteso', 'Esiti aperti'])
    expect(JSON.stringify(draft.adventure)).toContain('I personaggi possono trattare o cercare un guado.')
    expect(JSON.stringify(draft.adventure)).toContain('Il mondo continua.')
    expect(looksLikeCampaign('# Un’avventura\n## Sessione zero\n## Crisi: Il ponte\n## PNG')).toBe(false)
    expect(looksLikeCampaign('# Il mondo — Bibbia della campagna\n# PNG ricorrenti\n# Sessione zero per la campagna')).toBe(true)
  })
  it('riconosce le parti dai titoli principali', () => {
    expect(partKind('Personaggi non giocanti')).toBe('npcs')
    expect(partKind('Personaggi')).toBe('pcs')
    expect(partKind('Luogo: Sablewood')).toBe('location')
    expect(partKind('Note sparse')).toBeNull()
    const parts = splitCampaignParts(CAMPAIGN_TEMPLATE_MD)
    expect(parts.map((p) => p.kind)).toEqual(['campaign', 'location', 'adventure', 'pcs', 'npcs', 'factions', 'adversaries', 'environments', 'cards', 'loot', 'weapons', 'armors', 'tables'])
    expect(parts[1]).toMatchObject({ name: 'Il Quartiere dei Ponti' })
    expect(parts[1].markdown.startsWith('# Il Quartiere dei Ponti')).toBe(true)
    expect(looksLikeCampaign(CAMPAIGN_TEMPLATE_MD)).toBe(true)
    expect(looksLikeCampaign('# Solo un titolo\n\nTesto.')).toBe(false)
    // un'avventura e un luogo hanno sezioni con gli stessi nomi, ma non sono campagne
    expect(looksLikeCampaign(ADVENTURE_TEMPLATE_MD)).toBe(false)
    expect(looksLikeCampaign(locationTemplate('Valle'))).toBe(false)
  })

  it('le parti possono essere al secondo livello, sotto il titolo del documento', () => {
    const md = '# Il mio mondo\n\nIntro.\n\n## Luogo: Porto\n\n### Tratti distintivi\n\n## PNG\n\n### Ada\n- Motivazione: partire\n'
    const parts = splitCampaignParts(md)
    expect(parts.map((p) => [p.kind, p.name])).toEqual([
      ['campaign', 'Il mio mondo'],
      ['location', 'Porto'],
      ['npcs', 'PNG'],
    ])
    expect(parts[1].markdown).toBe('# Porto\n\n## Tratti distintivi')
  })

  it('legge ogni parte con il lettore giusto', () => {
    const b = parseCampaignBundle(CAMPAIGN_TEMPLATE_MD, { fileName: 'borgofumo.md', makeId, now: 0 })
    expect(b.name).toBe('Le Lanterne di Borgofumo')
    expect(b.frame).toMatchObject({
      name: 'Le Lanterne di Borgofumo',
      tagline: 'Una città di nebbia dove la luce è moneta e memoria.',
      toneFeel: ['Malinconico', 'Avventuroso', 'Misterioso'],
      themes: ['Memoria', 'Debiti', 'Comunità'],
      complexity: 2,
      sessionZeroQuestions: ['Quale ricordo custodisce la lanterna del tuo personaggio?', 'Chi in città ti deve una luce?'],
      source: 'custom',
    })
    expect(Object.keys(b.frame!.sections).sort()).toEqual(['gmPrinciples', 'incitingIncident', 'overview', 'pitch'])
    expect(b.locations.map((l) => l.name)).toEqual(['Il Quartiere dei Ponti'])
    expect(b.adventures.map((a) => a.name)).toEqual(['La Festa dei Lumi'])
    const nested = structureAdventure(markdownToBlocks(b.adventures[0].markdown), { fileName: 'lumi.md', kind: 'markdown', makeId })
    const nestedScene = nested.adventure.parts[0].scenes[0]
    expect(nestedScene.gmText).toContain('Chiedi ai giocatori:')
    expect(nestedScene.gmText).toContain('Porte aperte:')
    expect(b.pcSheets).toHaveLength(1)
    expect(b.npcs).toMatchObject([{ name: 'Orsola Funaia', difficulty: 12, motivation: 'Tenere in piedi i ponti del quartiere.' }])
    expect(b.factions.map((f) => f.name)).toEqual(['La Gilda dei Lampionai'])
    expect(b.adversaries).toMatchObject([{ name: 'Ladro di luce', type: 'Skulk', difficulty: 13, hp: 3, damage: '1d8+2', features: [{ name: 'Buio improvviso', kind: 'Action', fearCost: 1 }] }])
    expect(b.environments).toMatchObject([{ name: 'Mercato nella nebbia', type: 'Social', difficulty: 11 }])
    expect(b.cards).toMatchObject([{ name: 'Fiamma che ricorda', domain: 'Arcana', level: 1, type: 'Spell', recallCost: 1, source: 'custom' }])
    expect(b.loot.map((l) => [l.name, l.kind])).toEqual([
      ['Stoppino eterno', 'item'],
      ['Olio di nebbia', 'consumable'],
    ])
    expect(b.weapons).toMatchObject([{ name: 'Gancio da lampionaio', category: 'primary', tier: 1, trait: 'Finesse', range: 'Close', damage: 'd8+1', damageType: 'phy', burden: 2 }])
    expect(b.armors).toMatchObject([{ name: 'Mantello cerato', baseScore: 3, baseMajor: 5, baseSevere: 11 }])
    expect(b.tables).toMatchObject([{ name: "Cosa c'è nella nebbia", die: 4 }])
    expect(bundleCounts(b).map((c) => c.key)).toEqual(['frame', 'locations', 'adventures', 'pcSheets', 'npcs', 'factions', 'adversaries', 'environments', 'cards', 'loot', 'weapons', 'armors', 'tables'])
  })

  it('Word e PDF passano dai blocchi al Markdown con la stessa struttura', () => {
    const md = blocksToMarkdown(markdownToBlocks(CAMPAIGN_TEMPLATE_MD))
    const b = parseCampaignBundle(md, { fileName: 'borgofumo.docx', makeId, now: 0 })
    expect(b.locations).toHaveLength(1)
    expect(b.npcs.map((x) => x.name)).toEqual(['Orsola Funaia'])
    expect(b.cards.map((x) => x.name)).toEqual(['Fiamma che ricorda'])
    expect(b.adversaries.map((x) => x.name)).toEqual(['Ladro di luce'])
  })

  it('i dati del modello si leggono anche come testo semplice o uniti con «;»', () => {
    const md = [
      '# Campagna: Il Respiro',
      '- Tono: Meraviglia, Epopea',
      '- Temi: Memoria',
      '',
      'Complessità: 2; Autori: Il GM del tavolo; Sottotitolo: Campagna per i livelli 1–10',
      '',
      'Per cinque archi i protagonisti attraversano la foresta.',
    ].join('\n')
    const b = parseCampaignBundle(md, { fileName: 'respiro.md', makeId, now: 0 })
    expect(b.frame).toMatchObject({ complexity: 2, designers: 'Il GM del tavolo', tagline: 'Campagna per i livelli 1–10', toneFeel: ['Meraviglia', 'Epopea'] })
    expect(b.frame!.sections.pitch).toBe('Per cinque archi i protagonisti attraversano la foresta.')

    // senza «- » e su righe separate (paragrafo unico), con i pallini
    const plain = parseCampaignBundle('# Campagna: X\nTono: Cupo\nLivello di Complessità: •••\n\nTesto.', { fileName: 'x.md', makeId, now: 0 })
    expect(plain.frame).toMatchObject({ complexity: 3, toneFeel: ['Cupo'] })
    expect(plain.frame!.sections.pitch).toBe('Testo.')
  })

  it('il bottino di un luogo diventa armi, armature, oggetti e consumabili', () => {
    const md = [
      '# Valle',
      '## Bottino',
      '### Spada di brina',
      '- Tipo: arma primaria, Rango 2',
      '- Statistiche: Forza · Mischia · d10+2 fis · due mani',
      '',
      '**Gelo**: rallenta il bersaglio.',
      '### Corazza di corteccia',
      '- Tipo: armatura, Rango 1',
      '- Punteggio base: 4',
      '- Soglie base: 7/15',
      '### Pietra canora',
      'Oggetto. Canta quando qualcuno mente.',
      '### Tè di muschio',
      'Consumabile. Rimuovi 1 Stress.',
    ].join('\n')
    const loot = parseLocationMarkdown(md).sections.find((x) => x.kind === 'loot')!
    const gear = gearFromEntries(loot.entries, 'loc~v')
    expect(gear.weapons).toMatchObject([{ name: 'Spada di brina', tier: 2, trait: 'Strength', damage: 'd10+2', burden: 2, category: 'primary' }])
    expect(gear.armors).toMatchObject([{ name: 'Corazza di corteccia', tier: 1, baseScore: 4, baseMajor: 7, baseSevere: 15 }])
    expect(gear.loot.map((l) => [l.name, l.kind, l.text])).toEqual([
      ['Pietra canora', 'item', 'Canta quando qualcuno mente.'],
      ['Tè di muschio', 'consumable', 'Rimuovi 1 Stress.'],
    ])
  })
})

