import { expect, it } from 'vitest'
import { parseFrameEquipment } from './parseFrameEquipment.ts'
it('legge solo tabelle dei modelli italiani, con provenienza e ID distinti', () => {
  const result = parseFrameEquipment([{ page: 10, text: 'MODELLO INVENTATO\nArmi Primarie Fisiche\nNOME TRAT TO PORTATA DANNO IMPUGNATURA CARATTERISTICA\nRamo di\nQuercia Forza Mischia d8+2 fis A due mani —\nArmi Primarie Magiche\nTutte le armi magiche richiedono un tratto da Incantatore.\nCucchiaio Stellato Presenza Prossima d6 mag A una mano Brillante: emette luce soffusa.\nArmi Secondarie\nCoperchio Blu Forza Mischia d4 fis A una mano —\nArmature\nNOME SOGLIE BASE PUNTEGGIO BASE CARATTERISTICA\nGuscio di Salice 6 / 12 3 —\n10 Capitolo 5: La Valle Inventata' }], 'it')
  expect(result.weapons).toHaveLength(3); expect(result.armors).toHaveLength(1)
  expect(result.weapons[0]).toMatchObject({ name: 'Ramo di Quercia', tier: 1, frame: 'La Valle Inventata', trait: 'Strength', damage: 'd8+2', burden: 2 })
  expect(result.weapons[2].category).toBe('secondary'); expect(new Set(result.weapons.map((w) => w.id)).size).toBe(3)
  expect(result.armors[0]).toMatchObject({ baseMajor: 6, baseSevere: 12, baseScore: 3, frame: 'La Valle Inventata' })
})
it('non legge tabelle base prive di contesto né presume una traduzione inglese', () => {
  expect(parseFrameEquipment([{ page: 1, text: 'Armi Primarie Fisiche\nRamo Forza Mischia d8 fis A due mani —' }], 'it').weapons).toEqual([])
  expect(parseFrameEquipment([{ page: 1, text: 'Armature\nCorazza Inventata 6 / 12 3 —\nCapitolo 2: Equipaggiamento' }], 'it').armors).toEqual([])
  expect(parseFrameEquipment([{ page: 1, text: 'Armi Primarie Fisiche\nRamo Forza Mischia d8 fis A due mani —\nCapitolo 5: Inventato' }], 'en').weapons).toEqual([])
})
