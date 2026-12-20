import { describe, expect, it } from 'vitest'
import { ADVENTURE_TEMPLATE_MD } from '../../data/adventureTemplate.ts'
import { markdownToBlocks } from './markdown.ts'
import { structureAdventure, type AdventureDraft } from './structure.ts'
import { adventureToMarkdown, sceneNotesToMarkdown } from './toMarkdown.ts'

let n = 0
const read = (md: string, fileName = 'faro.md'): AdventureDraft => structureAdventure(markdownToBlocks(md), { fileName, kind: 'markdown', now: 0, makeId: (p) => `${p}-${n++}` })
const bestiary = (d: AdventureDraft) => ({ adversaries: d.adversaries.map((a) => a.template), environments: d.environments.map((e) => e.template) })
const scenes = (d: AdventureDraft) => d.adventure.parts.flatMap((p) => p.scenes)

describe('modello di avventura', () => {
  it('si importa con tutta la struttura e senza avvisi', () => {
    const d = read(ADVENTURE_TEMPLATE_MD)
    const a = d.adventure
    expect(a.title).toBe('Il Faro Spento')
    expect(a.subtitle).toBe('Un’avventura breve per Daggerheart')
    expect(a.meta).toMatchObject({ partySize: '4', level: '1', tier: 1, sessions: 1, tone: 'mistero e tempesta' })
    expect(a.gmTruth).toContain('patto con una creatura delle onde')
    expect(a.safety.questions).toEqual(['C’è qualcosa che preferite non vedere in scena?'])
    expect(a.rules[0]).toMatchObject({ title: 'Tracciato della marea (0–6)', suggestion: { kind: 'tracker', min: 0, max: 6 } })
    expect(a.parts.map((p) => p.title)).toEqual(['Parte 1 — Il porto', 'Parte 2 — Il faro'])
    expect(scenes(d).map((s) => s.title)).toEqual(['Scena 1: Il molo', 'Scena 2: La scogliera', 'Scena 3: La lanterna'])
    const [molo, scogliera, lanterna] = scenes(d)
    expect(molo.readAloud).toHaveLength(2)
    expect(molo.difficulties).toEqual([{ label: 'Presence', value: 12 }])
    expect(molo.countdowns).toEqual([{ name: 'La tempesta', start: 6, kind: 'consequence' }])
    expect(molo.encounter?.entries).toEqual([{ adversaryId: d.adversaries[0].template.id, count: 3 }])
    expect(scogliera.environmentId).toBe(d.environments[0].template.id)
    expect(lanterna.encounter?.entries[0]).toMatchObject({ adversaryId: d.adversaries[1].template.id, count: 1 })
    expect(d.adversaries.map((x) => [x.template.name, x.confidence])).toEqual([
      ['Granchio delle secche', 'high'],
      ['Orso Salmastro', 'high'],
    ])
    expect(d.environments[0].confidence).toBe('high')
    expect(a.cast.map((c) => [c.name, c.tag])).toEqual([
      ['Orso Salmastro', 'Guardiano del faro'],
      ['Ada Velaria', 'Pescatrice'],
    ])
    expect(a.locations.map((l) => l.name)).toEqual(['Punta Salmastra'])
    expect(a.epilogues).toHaveLength(1)
    expect(a.rewards).toHaveLength(1)
    expect(a.pregens?.[0]).toMatchObject({ name: 'Mira Fondalesta', classId: 'ranger', evasion: 12, ancestry: 'Umano', community: 'Marittima' })
    expect(a.appendix).toEqual([])
  })
})

describe('avventura esportata in Markdown', () => {
  it('non include testo di ambienti o avversari importati dal manuale', () => {
    const d = read(ADVENTURE_TEMPLATE_MD), lib = bestiary(d)
    lib.environments[0] = { ...lib.environments[0], source: 'import', impulses: 'TESTO AMBIENTE RISERVATO', features: [] }
    lib.adversaries[0] = { ...lib.adversaries[0], source: 'import', motives: 'TESTO MOSTRO RISERVATO', features: [] }
    const md = adventureToMarkdown(d.adventure, lib)
    expect(md).not.toContain('TESTO AMBIENTE RISERVATO'); expect(md).not.toContain('TESTO MOSTRO RISERVATO')
    expect(md).toContain(lib.environments[0].name); expect(md).toContain(lib.adversaries[0].name)
  })
  it('si rilegge con la stessa struttura', () => {
    const first = read(ADVENTURE_TEMPLATE_MD)
    const second = read(adventureToMarkdown(first.adventure, bestiary(first)))
    const [a, b] = [first.adventure, second.adventure]
    expect(b.title).toBe(a.title)
    expect(b.subtitle).toBe(a.subtitle)
    expect(b.meta).toEqual(a.meta)
    expect(b.premise).toBe(a.premise)
    expect(b.gmTruth).toBe(a.gmTruth)
    expect(b.safety).toEqual(a.safety)
    expect(b.rules.map((r) => [r.title, r.text, r.suggestion])).toEqual(a.rules.map((r) => [r.title, r.text, r.suggestion]))
    expect(b.parts.map((p) => [p.title, p.summary])).toEqual(a.parts.map((p) => [p.title, p.summary]))
    const strip = (d: AdventureDraft) =>
      scenes(d).map((s) => ({
        title: s.title,
        readAloud: s.readAloud,
        difficulties: s.difficulties,
        countdowns: s.countdowns,
        adversaries: s.adversaryIds.map((id) => d.adversaries.find((x) => x.template.id === id)?.template.name),
        encounter: s.encounter?.entries.map((e) => [d.adversaries.find((x) => x.template.id === e.adversaryId)?.template.name, e.count]),
        environment: d.environments.find((e) => e.template.id === s.environmentId)?.template.name ?? null,
      }))
    expect(strip(second)).toEqual(strip(first))
    for (const key of ['cast', 'locations', 'epilogues', 'rewards'] as const) {
      expect(b[key].map((e) => [e.name, e.tag, e.text])).toEqual(a[key].map((e) => [e.name, e.tag, e.text]))
    }
    const stats = (d: AdventureDraft) => d.adversaries.map(({ template: t }) => ({ ...t, id: '' }))
    expect(stats(second)).toEqual(stats(first))
    expect(second.environments.map(({ template: t }) => ({ ...t, id: '' }))).toEqual(first.environments.map(({ template: t }) => ({ ...t, id: '' })))
    const pregen = (d: AdventureDraft) => d.adventure.pregens?.map((p) => ({ ...p, id: '' }))
    expect(pregen(second)).toEqual(pregen(first))
  })

  it('una scena con un titolo da sezione resta una scena', () => {
    const d = read(ADVENTURE_TEMPLATE_MD)
    d.adventure.parts[0].scenes[1].title = 'Epiloghi sul ponte'
    const again = read(adventureToMarkdown(d.adventure, bestiary(d)))
    expect(scenes(again).map((s) => s.title)).toContain('Scena — Epiloghi sul ponte')
    expect(again.adventure.epilogues).toHaveLength(1)
  })

  it('gli appunti del GM elencano scene giocate, corrente e note', () => {
    const d = read(ADVENTURE_TEMPLATE_MD)
    const [molo, scogliera] = scenes(d)
    const md = sceneNotesToMarkdown(d.adventure, { [molo.id]: 'Ada si è unita al gruppo.' }, [molo.id], scogliera.id)
    expect(md).toContain('### Scena 1: Il molo (giocata)')
    expect(md).toContain('Ada si è unita al gruppo.')
    expect(md).toContain('### Scena 2: La scogliera (scena corrente)')
    expect(md).not.toContain('La lanterna')
  })
})
