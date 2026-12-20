import { describe, expect, it } from 'vitest'
import { ADVENTURE_TEMPLATE_MD } from '../data/adventureTemplate.ts'
import { pcToMarkdown } from '../rules/pcMarkdown.ts'
import { buildSheetFile } from '../rules/pcSheet.ts'
import { newPc, useStore } from '../store/useStore.ts'
import { locationTemplate, looksLikeLocation } from '../rules/locations.ts'
import { CAMPAIGN_TEMPLATE_MD } from '../data/campaignTemplate.ts'
import { detectDocument, detectFile, detectJson, detectPdf, familyOf } from './detectFile.ts'

const hero = () => ({ ...newPc(), name: 'Aria Ventolesta', level: 2 })

describe('import unico: riconoscimento dei file', () => {
  it('famiglia dal nome e dal tipo', () => {
    expect(familyOf('aria.dhpc.json')).toBe('json')
    expect(familyOf('Avventura.PDF')).toBe('pdf')
    expect(familyOf('faro.md')).toBe('document')
    expect(familyOf('faro.docx')).toBe('document')
    expect(familyOf('mappa.webp')).toBe('image')
    expect(familyOf('foto', 'image/png')).toBe('image')
    expect(familyOf('archivio.zip')).toBe('other')
    expect(familyOf('pioggia.ogg')).toBe('audio')
    expect(familyOf('tema', 'audio/mpeg')).toBe('audio')
  })

  it('JSON: scheda e backup (da ripristinare o da cui prendere i PG); nessun import specifico di Tessitura', () => {
    expect(detectJson(JSON.parse(JSON.stringify(buildSheetFile([hero()], { mode: 'complete', clean: false, includeNotes: true }))))).toEqual({ kind: 'pcs', sure: true })
    expect(detectJson({ source: 'tessitura', schemaVersion: 1 })).toHaveProperty('unknown')
    expect(detectJson(useStore.getState().exportBackup())).toEqual({ sure: false, options: ['backup', 'pcs'] })
    expect(detectJson({ format: 'cuore-della-tavola/full-backup' })).toEqual({ sure: false, options: ['backup', 'pcs'] })
    expect(detectJson({ qualcosa: 1 })).toHaveProperty('unknown')
  })

  it('PDF: segnalibri del manuale, piè di pagina delle carte, altrimenti una scelta', () => {
    expect(detectPdf({ fileName: 'x.pdf', outline: ['Introduzione', 'Blocchi Statistiche degli Avversari'], sample: '' })).toEqual({ kind: 'rulebook', sure: true })
    expect(detectPdf({ fileName: 'x.pdf', outline: ['Chapter Four: Campaign Frames'], sample: '' })).toEqual({ kind: 'rulebook', sure: true })
    expect(detectPdf({ fileName: 'x.pdf', outline: [], sample: 'Bardo … DH MB 12/270' })).toEqual({ kind: 'printed-cards', sure: true })
    expect(detectPdf({ fileName: 'Manuale base.pdf', outline: [], sample: '' })).toEqual({ sure: false, options: ['rulebook', 'adventure', 'printed-cards', 'homebrew'] })
    expect(detectPdf({ fileName: 'La torre.pdf', outline: ['Capitolo 1'], sample: 'Scena 1' })).toEqual({ sure: false, options: ['adventure', 'pcs', 'rulebook', 'printed-cards', 'homebrew'] })
    expect(detectPdf({ fileName: 'gruppo.pdf', outline: [], sample: 'DANNO E SALUTE\nARMI EQUIPAGGIATE\nPRIVILEGI DI CLASSE' })).toEqual({ kind: 'pcs', sure: true })
    expect(detectPdf({ fileName: 'gruppo.pdf', outline: [], sample: 'DANNO E SALUTE' })).toHaveProperty('sure', false)
  })

  it('PDF homebrew: carte sottoclasse sicure, scheda con carte dominio da confermare', () => {
    expect(detectPdf({ fileName: 'x.pdf', outline: [], sample: 'Shell Keeper Foundation SPELLCAST TRAIT: INSTINCT Brine Sense.' })).toEqual({ kind: 'homebrew', sure: true })
    expect(detectPdf({ fileName: 'x.pdf', outline: [], sample: 'Custode Privilegio base TRATTO DA INCANTATORE: ISTINTO' })).toEqual({ kind: 'homebrew', sure: true })
    const sheet = 'DAMAGE & HEALTH active weapons class feature'
    expect(detectPdf({ fileName: 'x.pdf', outline: [], sample: `${sheet} TIDE DOMAIN Spell` })).toEqual({ sure: false, options: ['homebrew', 'pcs'] })
    expect(detectPdf({ fileName: 'x.pdf', outline: [], sample: sheet })).toEqual({ kind: 'pcs', sure: true })
    expect(detectPdf({ fileName: 'Classe homebrew.pdf', outline: [], sample: '' })).toEqual({ sure: false, options: ['homebrew', 'pcs', 'adventure'] })
  })

  it('documenti: avventura con le scene, schede senza scene', () => {
    expect(detectDocument({ scenes: 3, sheets: 1 })).toEqual({ kind: 'adventure', sure: true })
    expect(detectDocument({ scenes: 0, sheets: 2 })).toEqual({ kind: 'pcs', sure: true })
    expect(detectDocument({ scenes: 0, sheets: 0 })).toEqual({ sure: false, options: ['adventure', 'pcs'] })
    expect(detectDocument({ scenes: 2, sheets: 0, location: true })).toEqual({ kind: 'location', sure: true })
  })

  it('un Markdown con le sezioni di un luogo va ai Luoghi, il modello d’avventura no', async () => {
    expect(await detectFile(new File([locationTemplate('Valle')], 'valle.md'))).toEqual({ kind: 'location', sure: true })
    expect(looksLikeLocation(ADVENTURE_TEMPLATE_MD)).toBe(false)
  })

  it('legge i file veri: modello d’avventura, scheda in Markdown, immagini e formati non supportati', async () => {
    expect(await detectFile(new File([ADVENTURE_TEMPLATE_MD], 'faro.md'))).toEqual({ kind: 'adventure', sure: true })
    expect(await detectFile(new File([pcToMarkdown(hero(), { shareable: false, includeNotes: false })], 'aria.md'))).toEqual({ kind: 'pcs', sure: true })
    expect(await detectFile(new File(['{ rotto'], 'x.json'))).toEqual({ unknown: 'Il file JSON è danneggiato o incompleto.' })
    expect(await detectFile(new File(['x'], 'pioggia.ogg', { type: 'audio/ogg' }))).toEqual({ kind: 'audio', sure: true })
    expect(await detectFile(new File([new Uint8Array([1, 2, 3])], 'mappa.png', { type: 'image/png' }))).toEqual({ sure: false, options: ['map', 'handout'] })
    expect(await detectFile(new File(['x'], 'vecchio.doc'))).toHaveProperty('unknown')
    expect(await detectFile(new File(['x'], 'archivio.zip'))).toHaveProperty('unknown')
  })

  it('diario delle sessioni: titoli «Sessione N» riconosciuti, testo semplice con il diario come prima scelta', async () => {
    expect(await detectFile(new File(['# Sessione 1 — Arrivo\nTesto inventato.\n\n# Sessione 2\nAltro testo.'], 'diario.md'))).toEqual({ kind: 'diary', sure: true })
    const plain = await detectFile(new File(['Solo appunti inventati.'], 'appunti.txt'))
    expect(plain).toMatchObject({ sure: false })
    expect('options' in plain && plain.options[0]).toBe('diary')
    // sessioni con sottotitoli liberi: diario o avventura, si chiede
    expect(await detectFile(new File(['# Sessione 1 — Arrivo\n\n## Cosa è successo\nTesto inventato.\n\n# Sessione 2\n\n## Bottino\nOro inventato.'], 'diario.md'))).toEqual({ sure: false, options: ['diary', 'adventure'] })
    // nessun formato specifico di Tessitura
    expect(await detectFile(new File(['1\n00:00:01,000 --> 00:00:02,000\nCiao\n'], 'sera.srt'))).toHaveProperty('unknown')
  })

  it('un’avventura divisa in sessioni resta un’avventura: scene numerate, schede o sessioni dentro archi', async () => {
    const scenes = '# La torre inventata\n\n## Sessione 1 — Le ombre\n\n### Scena 1 — Il mercato\nI PG arrivano.\n\n## Sessione 2 — La torre\n\n### Scena 2 — La scala\nSalgono.'
    expect(await detectFile(new File([scenes], 'torre.md'))).toEqual({ kind: 'adventure', sure: true })
    const arcs = '# Guida inventata\n\n## Parte I — Le crepe\n\n### Sessione 1 — La rocca\nTesto.\n\n### Sessione 2 — La strada\nTesto.\n\n## Parte II — Le mappe\n\n### Il nodo\nTesto.'
    expect(await detectFile(new File([arcs], 'guida.md'))).toEqual({ kind: 'adventure', sure: true })
  })

  it('una campagna intera in Markdown va all’import di campagna, prima di luoghi e avventure', async () => {
    expect(await detectFile(new File([CAMPAIGN_TEMPLATE_MD], 'borgofumo.md'))).toEqual({ kind: 'campaign', sure: true })
    expect(await detectFile(new File([ADVENTURE_TEMPLATE_MD], 'faro.md'))).toEqual({ kind: 'adventure', sure: true })
  })
})

