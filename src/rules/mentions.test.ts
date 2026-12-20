import { describe, expect, it } from 'vitest'
import { activeMention, findMentions, insertMention, mentionTargets, suggestMentions } from './mentions.ts'

const targets = mentionTargets({
  pcs: [{ id: 'p1', name: 'Aria' }],
  npcs: [
    { id: 'n1', name: 'Mastro Ottone' },
    { id: 'n2', name: 'aria' },
  ],
  pins: [{ id: 'm1', name: 'Porto Salmastro' }],
  adversaries: [{ id: 'a1', name: 'Lupo Ombra' }],
  encounters: [{ id: 'e1', name: 'Imboscata al ponte' }],
})

describe('@-menzioni', () => {
  it('elenca PG, PNG, luoghi, avversari e scontri; a parità di nome vince il PG', () => {
    expect(targets.map((t) => `${t.kind}:${t.name}`)).toEqual(['pc:Aria', 'npc:Mastro Ottone', 'place:Porto Salmastro', 'adversary:Lupo Ombra', 'encounter:Imboscata al ponte'])
  })

  it('trova @[Nome] e @Nome, senza accenti né maiuscole, senza doppioni e senza email', () => {
    const text = 'Con @[mastro ottone] a @[Porto Salmastro]; @Aria lo segue. Di nuovo @aria. Scrivi a gm@aria.it, poi @Nessuno.'
    expect(findMentions(text, targets).map((t) => t.id)).toEqual(['n1', 'm1', 'p1'])
  })

  it('menzione in corso: con e senza parentesi', () => {
    expect(activeMention('Parla con @Ma', 13)).toEqual({ start: 10, query: 'Ma' })
    expect(activeMention('Parla con @[Mastro O', 20)).toEqual({ start: 10, query: 'Mastro O' })
    expect(activeMention('Parla con @Mastro O', 19)).toBeNull()
    expect(activeMention('scrivi a gm@aria', 16)).toBeNull()
    expect(activeMention('@', 1)).toEqual({ start: 0, query: '' })
  })

  it('suggerimenti e inserimento', () => {
    expect(suggestMentions('o', targets).map((t) => t.name)).toEqual(['Mastro Ottone', 'Porto Salmastro', 'Lupo Ombra', 'Imboscata al ponte'])
    expect(suggestMentions('lu', targets).map((t) => t.name)).toEqual(['Lupo Ombra'])
    expect(insertMention('Con @Ma e poi', 4, 7, 'Mastro Ottone')).toEqual({ text: 'Con @[Mastro Ottone] e poi', caret: 21 })
    expect(insertMention('Con @Ar', 4, 7, 'Aria')).toEqual({ text: 'Con @Aria ', caret: 10 })
  })
})
