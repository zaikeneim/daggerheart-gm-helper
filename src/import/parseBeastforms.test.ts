import { describe, expect, it } from 'vitest'
import { parseBeastforms, titleCase } from './parseBeastforms.ts'

// pagine inventate che imitano l'impaginazione delle due edizioni: nessun testo del manuale
const IT = `DRUIDO
Testo della classe.
OPZIONI DI FORMA BESTIALE
Spiegazione delle voci.
RANGO 1
SALTATORE DI PALUDE
(Rana, Rospo, ecc.)
Agilità +1 | Evasione +2
Mischia, Agilità, d4 fisico
Vantaggio: saltare, nuotare,
gracidare
Lingua Lunga: Afferrate un oggetto a distan-
za Prossima.
Delicato: Con un danno Maggiore o più grave
abbandonate la forma.
32 Capitolo 1: Classe
RANGO 3
CINGHIALE DELLE NEBBIE
(Cinghiale, Facocero
Gigante, ecc.)
Forza +2 | Evasione +1
Ravvicinata, Forza, d10+5 magico
Vantaggio: caricare, scavare
Cotenna Dura: Guadagnate bonus +2 alle soglie di danno.
BESTIA ANTICA
(Opzioni di Rango 1 Potenziate)
Evoluto: Scegliete una forma di rango 1:
• +6 ai tiri di danno
• +2 all’Evasione
IBRIDO STRANO
(Grifone, ecc.)
Forza +2 | Evasione +3
Mischia, Forza, d10+8 fisico
Privilegio dell’Ibrido: Unite due forme.
36 Capitolo 1: Classe
DOMANDE SUL BACKGROUND
• Una domanda?`

const EN = `BEASTFORM OPTIONS
How to read an entry.
TIER 1
MARSH HOPPER
(Frog, Toad, etc.)
Agility +1 | Evasion +2
Melee Agility d4 phy
Gain advantage on: leap, swim
Long Tongue: Grab an object within Very
Close range.
32 Chapter 1: Class
TIER 4
STRANGE HYBRID
(Chimera, etc.)
Strength +3 | Evasion +2
Strength Melee d12+10
Hybrid Features: Combine three forms.`

describe('Forme Bestiali dal manuale', () => {
  it('edizione italiana: valori, vantaggi su più righe, privilegi, tipi speciali', () => {
    const forms = parseBeastforms([{ page: 36, text: IT }])
    expect(forms.map((f) => [f.name, f.tier, f.kind])).toEqual([
      ['Saltatore di Palude', 1, 'standard'],
      ['Cinghiale delle Nebbie', 3, 'standard'],
      ['Bestia Antica', 3, 'evolved'],
      ['Ibrido Strano', 3, 'hybrid'],
    ])
    expect(forms[0]).toMatchObject({
      id: 'imp-beastform-saltatore-di-palude',
      examples: 'Rana, Rospo',
      trait: 'agility',
      traitBonus: 1,
      evasion: 2,
      attack: { range: 'Melee', trait: 'agility', damage: 'd4', damageType: 'phy' },
      advantages: ['saltare', 'nuotare', 'gracidare'],
    })
    expect(forms[0].features).toEqual([
      { name: 'Lingua Lunga', text: 'Afferrate un oggetto a distanza Prossima.' },
      { name: 'Delicato', text: 'Con un danno Maggiore o più grave abbandonate la forma.' },
    ])
    expect(forms[1]).toMatchObject({ examples: 'Cinghiale, Facocero Gigante', attack: { range: 'Close', trait: 'strength', damage: 'd10+5', damageType: 'mag' } })
    expect(forms[2].features[0].text).toBe('Scegliete una forma di rango 1:\n• +6 ai tiri di danno\n• +2 all’Evasione')
  })

  it('edizione inglese: attacco senza virgole e senza tipo di danno', () => {
    const forms = parseBeastforms([{ page: 33, text: EN }])
    expect(forms.map((f) => [f.name, f.tier, f.kind])).toEqual([
      ['Marsh Hopper', 1, 'standard'],
      ['Strange Hybrid', 4, 'hybrid'],
    ])
    expect(forms[0]).toMatchObject({ advantages: ['leap', 'swim'], features: [{ name: 'Long Tongue', text: 'Grab an object within Very Close range.' }] })
    expect(forms[1].attack).toEqual({ range: 'Melee', trait: 'strength', damage: 'd12+10', damageType: 'phy' })
  })

  it('senza la sezione delle forme non trova nulla', () => {
    expect(parseBeastforms([{ page: 1, text: 'RANGO 1\nNOME\n(x)' }])).toEqual([])
    expect(titleCase('GRANDE BESTIA ALATA')).toBe('Grande Bestia Alata')
  })
})
