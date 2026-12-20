import { deflateSync } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'

/** PNG pieno di un colore, generato al volo: nessuna immagine di terzi */
function portraitPng(): Buffer {
  const width = 40, height = 40
  const crc = (buf: Buffer) => {
    let c = ~0
    for (const byte of buf) {
      c ^= byte
      for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
    }
    return ~c >>> 0
  }
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8)
    head.writeUInt32BE(data.length, 0)
    head.write(type, 4)
    const tail = Buffer.alloc(4)
    tail.writeUInt32BE(crc(Buffer.concat([Buffer.from(type), data])), 0)
    return Buffer.concat([head, data, tail])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const rows = Buffer.concat(Array.from({ length: height }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x55)])))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

const library = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:adversaries')!))
/** Un primo salvataggio dello store: senza, i campi scritti a mano in localStorage non vengono riletti */
async function firstSave(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
}

test('Orda di rango 2 dalle regole: mediana del compendio, controlli non bloccanti, ritratto e cartellino homebrew', async ({ page, context }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await firstSave(page)
  // tre Orde «dei manuali» inventate, uno scontro vuoto già iniziato
  await page.evaluate(() => {
    const horde = (n: number, patch: object) => ({ id: `imp-adv-orda-${n}`, name: `Orda inventata ${n}`, source: 'import', tier: 2, type: 'Horde', description: '', motives: '', difficulty: 14, major: 10, severe: 20, hp: 7, stress: 3, atk: 2, attackName: 'Morsi', range: 'Melee', damage: '2d6+3', damageType: 'phy', experiences: [], features: [], hordePerHp: 2, hordeDamage: '2d4+1', ...patch })
    localStorage.setItem('daggerheart-gm-helper:adversaries', JSON.stringify([horde(1, { difficulty: 13, hp: 6 }), horde(2, { difficulty: 15, hp: 8 }), horde(3, {})]))
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [] }))
  })
  await page.goto('/#/compendio/avversari')
  await page.reload()

  await page.getByRole('button', { name: 'Dalle regole…' }).click()
  const builder = page.getByRole('dialog', { name: 'Nuovo avversario dalle regole' })
  await builder.getByLabel('Rango').selectOption('2')
  await builder.getByLabel('Tipo').selectOption('Horde')
  const table = builder.getByRole('table', { name: 'Valori proposti' })
  await expect(table.locator('caption')).toHaveText('Basati su 3 blocchi ufficiali di rango 2.')
  await expect(table.getByRole('row', { name: /Difficoltà/ })).toContainText('14mediana di 3 blocchi del compendio')
  await expect(table.getByRole('row', { name: /^PF/ })).toContainText('7')
  await expect(table.getByRole('row', { name: /Orda \(X\/PF\)/ })).toContainText('2')
  await builder.getByRole('button', { name: 'Continua nell’editor' }).click()

  const fresh = page.getByRole('dialog', { name: 'Nuovo avversario' })
  await expect(fresh.getByLabel('PF', { exact: true })).toHaveValue('7')
  await expect(fresh.getByLabel('Orda (X/PF)')).toHaveValue('2')
  await expect(fresh.getByLabel('Danno a metà PF')).toHaveValue('2d4+1')
  await fresh.getByLabel('Nome', { exact: true }).fill('Orda di vasi animati')
  // il titolo del dialogo segue il nome
  const editor = page.getByRole('dialog', { name: 'Orda di vasi animati' })
  await editor.getByLabel('Difficoltà').fill('22')
  // l'avviso spiega lo scostamento ma il salvataggio resta possibile
  await expect(editor.getByText('Difficoltà 22: la mediana di 3 blocchi dello stesso rango e tipo è 14.')).toBeVisible()
  await editor.getByLabel('Difficoltà').fill('15')
  await expect(editor.getByText(/^Difficoltà 22/)).toHaveCount(0)
  await editor.getByLabel('Immagine per Orda di vasi animati').setInputFiles({ name: 'vasi-inventati.png', mimeType: 'image/png', buffer: portraitPng() })
  await expect(editor.getByRole('img', { name: 'Ritratto di Orda di vasi animati' })).toBeVisible()
  await expect(editor.getByRole('checkbox', { name: /Homebrew: creato o modificato dal tavolo/ })).toBeChecked()
  await page.screenshot({ path: info.outputPath('editor.png'), fullPage: true })
  await editor.getByRole('button', { name: 'Salva' }).click()
  await expect(editor).toHaveCount(0)

  const saved = (await library(page)).find((a: { name: string }) => a.name === 'Orda di vasi animati')
  expect(saved).toMatchObject({ source: 'custom', homebrew: true, tier: 2, type: 'Horde', difficulty: 15, hp: 7, hordePerHp: 2, hordeDamage: '2d4+1' })
  expect(saved.portraitKey).toMatch(/^portrait:/)

  // compendio: cartellino nell'elenco e nel blocco, filtro per origine
  const item = page.locator('.card', { hasText: 'Orda di vasi animati' }).first()
  await expect(item.locator('.tag', { hasText: 'homebrew' })).toBeVisible()
  // l'elenco segue il filtro; il dettaglio selezionato resta aperto
  const listed = (name: string) => page.locator('button.card', { hasText: name })
  await page.getByLabel('Filtra per origine').selectOption('homebrew')
  await expect(listed('Orda inventata 1')).toHaveCount(0)
  await expect(listed('Orda di vasi animati')).toHaveCount(1)
  await page.getByLabel('Filtra per origine').selectOption('import')
  await expect(listed('Orda di vasi animati')).toHaveCount(0)
  await expect(listed('Orda inventata 1')).toHaveCount(1)
  await page.getByLabel('Filtra per origine').selectOption('')

  // scontro: ritratto e cartellino
  await page.goto('/#/scontro')
  await page.getByRole('button', { name: '+ Avversario' }).click()
  const add = page.getByRole('dialog', { name: 'Aggiungi allo scontro' })
  await add.locator('.row.between', { hasText: 'Orda di vasi animati' }).getByRole('button', { name: 'Aggiungi' }).click()
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Orda di vasi animati 1', exact: true }) })
  await expect(card.locator('.tag', { hasText: 'homebrew' })).toBeVisible()
  await expect(card.locator('img.portrait-combat')).toBeVisible()
  await page.screenshot({ path: info.outputPath('scontro.png'), fullPage: true })

  // schermo dei giocatori
  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.locator('.ps-adv', { hasText: 'Orda di vasi animati 1' }).locator('.tag', { hasText: 'homebrew' })).toBeVisible()
  expect(errors).toEqual([])
})

test('dal PNG nemico al blocco statistiche: Solitario proposto, nome e ritratto passano, collegamento sul PNG', async ({ page }) => {
  await firstSave(page)
  await page.evaluate(() => {
    const campaign = JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!)
    campaign.npcs = [{ id: 'npc-regina', name: 'Regina di Sale', role: 'villain', homebrew: true, portraitKey: 'portrait:regina-inventata', description: 'Corona di cristalli inventati.', motivation: 'Seccare il mare inventato.', difficulty: null, ally: false, shared: false, features: [], notes: '' }]
    localStorage.setItem('daggerheart-gm-helper:campaign', JSON.stringify(campaign))
  })
  await page.goto('/#/campagna/png')
  await page.reload()
  const npc = page.locator('.card', { hasText: 'Regina di Sale' })
  await npc.getByRole('button', { name: /Regina di Sale/ }).click()
  await npc.getByRole('button', { name: 'Crea il blocco statistiche dalle regole…' }).click()
  const builder = page.getByRole('dialog', { name: 'Nuovo avversario dalle regole' })
  await expect(builder.getByLabel('Tipo')).toHaveValue('Solo')
  await builder.getByRole('button', { name: 'Continua nell’editor' }).click()
  const editor = page.getByRole('dialog', { name: 'Regina di Sale' })
  await expect(editor.getByLabel('Nome', { exact: true })).toHaveValue('Regina di Sale')
  await editor.getByRole('button', { name: 'Salva' }).click()
  await expect(npc.getByText('Blocco statistiche: Regina di Sale · Rango 1')).toBeVisible()
  const campaign = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!))
  const adversary = (await library(page)).find((a: { name: string }) => a.name === 'Regina di Sale')
  expect(adversary).toMatchObject({ type: 'Solo', homebrew: true, portraitKey: 'portrait:regina-inventata', description: 'Corona di cristalli inventati.', motives: 'Seccare il mare inventato.' })
  expect(campaign.npcs[0].adversaryId).toBe(adversary.id)
})
