import { afterEach, describe, expect, it } from 'vitest'
import { EN, EN_PARTS } from './en.ts'
import { appLocale, formatDate, formatNumber, setAppLangForTests, t, tn } from './i18n.ts'
import { adversaryTypeLabel, classLabel, I18N_DATA_KEYS, rangeLabel, subclassLabel, traitLabel } from './labels.ts'
import { domainLabel } from '../rules/constants.ts'
import { rangeLabel as utilsRangeLabel, traitLabel as utilsTraitLabel } from '../utils.ts'

const FILES = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!./en.ts', '!./en/**'], { query: '?raw', import: 'default', eager: true })

const unescape = (s: string) => s.replace(/\\(['"`\\])/g, '$1').replace(/\\n/g, '\n')
const QUOTED = String.raw`(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"|` + '`' + String.raw`((?:\\.|[^` + '`' + String.raw`\\$])*)` + '`)'

/** Chiavi scritte nel codice: `t('…')` e la forma plurale di `tn(n, '…', '…')` */
function keysInCode() {
  const single = new Map<string, string>()
  const plural = new Map<string, string>()
  const dynamic: string[] = []
  for (const [path, raw] of Object.entries(FILES)) {
    // gli esempi nei commenti non sono testi dell'interfaccia (i // degli indirizzi web seguono i due punti, restano)
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
    for (const m of code.matchAll(new RegExp(String.raw`\bt\(\s*` + QUOTED, 'g'))) single.set(unescape(m[1] ?? m[2] ?? m[3]), path)
    for (const m of code.matchAll(new RegExp(String.raw`\btn\(\s*[^,()]+(?:\([^()]*\))?\s*,\s*` + QUOTED + String.raw`\s*,\s*` + QUOTED, 'g'))) plural.set(unescape(m[4] ?? m[5] ?? m[6]), path)
    // un testo composto con ${…} non si può tradurre: si usano i segnaposto {nome}
    for (const m of code.matchAll(/\btn?\(\s*`[^`]*\$\{/g)) dynamic.push(`${path}: ${m[0]}`)
  }
  return { single, plural, dynamic }
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('dizionario inglese', () => {
  const { single, plural, dynamic } = keysInCode()

  it('ogni testo dell’interfaccia passato a t() o tn() ha la sua traduzione', () => {
    const missing = [...single.keys(), ...I18N_DATA_KEYS].filter((k) => k && typeof EN[k] !== 'string')
    const missingPlural = [...plural.keys()].filter((k) => !EN[k] || typeof EN[k] !== 'object')
    expect({ missing, missingPlural }).toEqual({ missing: [], missingPlural: [] })
  })

  it('nessuna voce inutile', () => {
    const used = new Set([...single.keys(), ...plural.keys(), ...I18N_DATA_KEYS])
    expect(Object.keys(EN).filter((k) => !used.has(k))).toEqual([])
  })

  it('niente testi composti con ${…} dentro t()', () => {
    expect(dynamic).toEqual([])
  })

  it('i segnaposto della traduzione sono quelli del testo italiano', () => {
    const wrong = Object.entries(EN).filter(([it, en]) => {
      if (typeof en === 'string') return placeholders(en).join() !== placeholders(it).join()
      const allowed = new Set([...placeholders(it), 'n'])
      return [...placeholders(en.one), ...placeholders(en.other)].some((p) => !allowed.has(p))
    })
    expect(wrong.map(([it]) => it)).toEqual([])
  })

  it('due aree non traducono lo stesso testo in modi diversi', () => {
    const seen = new Map<string, unknown>()
    const clashes: string[] = []
    for (const part of Object.values(EN_PARTS)) {
      for (const [key, value] of Object.entries(part)) {
        if (seen.has(key) && JSON.stringify(seen.get(key)) !== JSON.stringify(value)) clashes.push(key)
        seen.set(key, value)
      }
    }
    expect(clashes).toEqual([])
  })
})

describe('t, tn e formati', () => {
  afterEach(() => setAppLangForTests('it'))

  it('in italiano il testo resta com’è, con i segnaposto riempiti', () => {
    expect(t('Successo critico')).toBe('Successo critico')
    expect(tn(1, 'una carta', '{n} carte')).toBe('una carta')
    expect(tn(3, 'una carta', '{n} carte')).toBe('3 carte')
    expect(appLocale()).toBe('it-IT')
  })

  it('in inglese traduce e ricade sull’italiano se la voce manca', () => {
    setAppLangForTests('en')
    expect(t('Successo critico')).toBe('Critical success')
    expect(t('Testo senza traduzione {x}', { x: 2 })).toBe('Testo senza traduzione 2')
    expect(appLocale()).toBe('en-US')
    expect(formatNumber(1234.5)).toBe('1,234.5')
    expect(formatDate(Date.UTC(2026, 11, 14, 12), { timeZone: 'UTC' })).toBe('12/14/2026')
  })

  it('etichette dei dati: chiavi invariate, nome nella lingua dell’app', () => {
    expect([rangeLabel('Very Close'), adversaryTypeLabel('Standard'), traitLabel('finesse'), domainLabel('Blade'), classLabel('rogue'), subclassLabel('Ladro')]).toEqual(['Prossima', 'Avversario Base', 'Astuzia', 'Lame', 'Fuorilegge', 'Ladro'])
    setAppLangForTests('en')
    expect([rangeLabel('Very Close'), adversaryTypeLabel('Standard'), traitLabel('finesse'), domainLabel('Blade'), classLabel('rogue'), subclassLabel('Ladro')]).toEqual(['Very Close', 'Standard', 'Finesse', 'Blade', 'Rogue', 'Syndicate'])
  })

  it('un segnaposto senza valore diventa testo vuoto, come in JSX', () => {
    expect(t('Bersaglio: {name}.', { name: undefined })).toBe('Bersaglio: .')
    expect(t('Bersaglio: {name}.', { name: null })).toBe('Bersaglio: .')
    expect(t('Bersaglio: {name}.', { name: 0 })).toBe('Bersaglio: 0.')
  })

  it('etichette brevi di utils (portata e tratto, in qualsiasi maiuscola) seguono la lingua', () => {
    expect([utilsRangeLabel('melee'), utilsRangeLabel('Very Far'), utilsTraitLabel('Agility'), utilsRangeLabel('Altrove')]).toEqual(['Mischia', 'Remota', 'Agilità', 'Altrove'])
    setAppLangForTests('en')
    expect([utilsRangeLabel('melee'), utilsRangeLabel('very far'), utilsTraitLabel('agility'), utilsRangeLabel('Altrove')]).toEqual(['Melee', 'Very Far', 'Agility', 'Altrove'])
  })
})
