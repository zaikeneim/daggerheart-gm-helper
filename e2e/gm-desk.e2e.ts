import { expect, test, type Page } from '@playwright/test'
async function desk(page: Page) {
  await page.goto('/#/sessione')
  const area = page.getByRole('region', { name: 'Riferimenti fissati del GM', exact: true })
  const launcher = page.getByRole('button', { name: 'Riferimenti del GM', exact: true })
  await expect(launcher).toBeVisible()
  if (await launcher.getAttribute('aria-expanded') === 'false') await launcher.click()
  await expect(area).toBeVisible()
  return area
}
async function reminder(page: Page, title: string) {
  const area = await desk(page)
  await area.getByText(/^Gestisci riferimenti/).click()
  await area.getByRole('textbox', { name: 'Titolo del promemoria', exact: true }).fill(title)
  await area.getByRole('textbox', { name: 'Testo originale del promemoria', exact: true }).fill(`PRIVATO ${title}`)
  await area.getByRole('button', { name: 'Fissa al tavolo', exact: true }).click()
  return area
}
test('promemoria, ordine da tastiera, colonne, rimozione e privacy senza cambiare scena', async ({ page, context }, info) => {
  const area = await reminder(page, 'Prima traccia')
  await area.getByRole('textbox', { name: 'Titolo del promemoria', exact: true }).fill('Seconda traccia')
  await area.getByRole('textbox', { name: 'Testo originale del promemoria', exact: true }).fill('PRIVATO seconda')
  await area.getByRole('button', { name: 'Fissa al tavolo', exact: true }).click()
  await area.getByRole('button', { name: 'Pannello 2: sposta prima', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(area.getByRole('article', { name: 'Riferimento 1', exact: true })).toContainText('Seconda traccia')
  await area.getByRole('combobox', { name: 'Colonne dei riferimenti', exact: true }).selectOption('3')
  await area.getByText(/^Gestisci riferimenti/).click()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await area.screenshot({ path: info.outputPath(`riferimenti-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('PRIVATO')
  await page.reload()
  await expect(area.getByRole('article', { name: 'Riferimento 1', exact: true })).toContainText('Seconda traccia')
  await expect(area.getByRole('combobox', { name: 'Colonne dei riferimenti', exact: true })).toHaveValue('3')
  await area.getByRole('button', { name: 'Pannello 1: rimuovi', exact: true }).click()
  await page.getByRole('button', { name: 'Rimuovi riferimento', exact: true }).click()
  await expect(area.getByRole('article')).toHaveCount(1)
})

test('scene e copie ambiente, conto vivo e carta: solo riferimenti, lacune visibili e limite', async ({ page, context }, info) => {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.goto('/#/campagna/avventura'); await page.getByRole('button', { name: 'Importa avventura…', exact: true }).first().click()
  const d = page.getByRole('dialog', { name: 'Importa un’avventura', exact: true })
  await d.getByText('Come preparare un file per l’import', { exact: true }).click()
  await d.getByRole('button', { name: 'Prova con l’avventura d’esempio', exact: true }).click()
  await d.getByRole('button', { name: 'Salva l’avventura', exact: true }).click()
  await d.getByRole('button', { name: 'Apri l’avventura', exact: true }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pc = JSON.parse(localStorage.getItem(key)!)[0]
    pc.domainCards = [{ id: 'owned', card: { id: 'custom', source: 'custom', name: 'Carta originale privata', domain: 'Blade', level: 1, type: 'Ability', recallCost: 0, text: 'PRIVATO dettaglio carta' }, inLoadout: true, exhausted: false, tokens: 2 }]
    localStorage.setItem(key, JSON.stringify([pc]))
    localStorage.setItem('daggerheart-gm-helper:countdowns', JSON.stringify([{ id: 'clock', name: 'Conto originale privato', start: 4, current: 4, mode: 'standard', kind: 'normal', longTerm: false, trigger: 'PRIVATO innesco', beats: {}, triggeredTimes: 0 }]))
  })
  await page.reload()
  const current = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).adventures[0].currentSceneId)
  const area = await desk(page); await area.getByText(/^Gestisci riferimenti/).click()
  for (const kind of ['scene', 'environment', 'countdown', 'card']) {
    await area.getByRole('combobox', { name: 'Tipo di riferimento', exact: true }).selectOption(kind)
    const options = area.getByRole('combobox', { name: 'Riferimento da fissare', exact: true })
    await expect(options.locator('option')).not.toHaveCount(1)
    await options.selectOption({ index: 1 })
    await area.getByRole('button', { name: 'Fissa al tavolo', exact: true }).click()
    await expect(area.getByRole('alert')).toHaveCount(0)
  }
  await expect(area.getByRole('article')).toHaveCount(4)
  await area.getByRole('combobox', { name: 'Riferimento da fissare', exact: true }).selectOption({ index: 1 })
  await area.getByRole('button', { name: 'Fissa al tavolo', exact: true }).click()
  await expect(area.getByRole('alert')).toContainText('quattro')
  const clock = area.getByRole('article', { name: 'Riferimento 3', exact: true })
  await clock.getByRole('button', { name: 'Conto originale privato: avanza di 1', exact: true }).click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:countdowns')!)[0].current)).toBe(3)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).adventures[0].currentSceneId)).toBe(current)
  const pins = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).gmDesk.pins)
  expect(JSON.stringify(pins)).not.toMatch(/gmText|PRIVATO|features/)
  await area.getByText(/^Gestisci riferimenti/).click()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await area.screenshot({ path: info.outputPath(`schede-fissate-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('PRIVATO')
  await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:countdowns', '[]')); await page.reload()
  await expect(area.getByRole('article', { name: 'Riferimento 3', exact: true })).toContainText('Riferimento non disponibile')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:countdowns')!))).toEqual([])
})

test('finestra obsoleta non sovrascrive i pannelli e la prima campagna non invade la seconda', async ({ page, context }) => {
  await reminder(page, 'Prima campagna')
  const other = await context.newPage(); const area2 = await desk(other)
  await area2.getByRole('combobox', { name: 'Colonne dei riferimenti', exact: true }).selectOption('3')
  const area = page.getByRole('region', { name: 'Riferimenti fissati del GM', exact: true })
  await area.getByRole('combobox', { name: 'Colonne dei riferimenti', exact: true }).selectOption('3')
  await expect(area.getByRole('alert')).toContainText('altra finestra')
  await page.reload()
  await page.locator('.campaign-button').click(); await page.getByRole('button', { name: '+ Nuova campagna…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Crea nuova campagna', exact: true })
  await d.getByRole('textbox').fill('Seconda campagna')
  await d.getByRole('button', { name: 'Crea campagna', exact: true }).click()
  await expect(page.getByText('PRIVATO Prima campagna', { exact: true })).toHaveCount(0)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).gmDesk)).toBeUndefined()
})
