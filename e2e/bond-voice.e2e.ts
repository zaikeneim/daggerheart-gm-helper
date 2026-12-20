import { expect, test } from '@playwright/test'

test('Legami: un giocatore parla all’altro oppure il PG pone la domanda al compagno', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs'
    const pcs = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key, JSON.stringify(pcs.map((pc: object, i: number) => ({ ...pc, id: `bond-${i}`, name: i === 0 ? 'Aria' : 'Bram' }))))
  })
  await page.goto('/#/narrativa/domande')
  await page.reload()
  await page.getByRole('combobox', { name: 'Momento della partita' }).selectOption('legami')
  await page.getByRole('combobox', { name: 'Chi pone la domanda sui legami' }).selectOption('bond-0')
  await page.locator('section').getByRole('button', { name: 'Domande', exact: true }).click()
  const voice = page.getByRole('combobox', { name: 'Voce delle domande sui legami' })
  await expect(voice).toHaveValue('players')
  await expect(page.getByText('Giocatore di Aria al giocatore di Bram:', { exact: true })).toHaveCount(6)
  await page.getByRole('button', { name: 'Segna nel diario' }).first().click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!).at(-1).text)).toContain('Giocatore di Aria al giocatore di Bram:')
  await voice.selectOption('character')
  await expect(page.getByText('Aria a Bram:', { exact: true })).toHaveCount(6)
  await expect(page.getByText('Giocatore di Aria al giocatore di Bram:', { exact: true })).toHaveCount(0)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.screenshot({ path: info.outputPath(`legami-voce-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await page.getByRole('combobox', { name: 'Momento della partita' }).selectOption('passato')
  await expect(voice).toHaveCount(0)
  expect(errors).toEqual([])
})
