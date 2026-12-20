import { expect, test, type Page } from '@playwright/test'

async function open(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const base = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    const traits = { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([{ ...base, id: 'a', name: 'Leader inventato', hope: 4, traits }, { ...base, id: 'b', name: 'Alleato inventato', hope: 4, traits }]))
    localStorage.setItem('daggerheart-gm-helper:countdowns', JSON.stringify([{ id: 'clock', name: 'Conto inventato', start: 6, current: 6, mode: 'standard', kind: 'normal', longTerm: false, trigger: '', beats: {}, triggeredTimes: 0 }]))
  })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Cooperazione al tavolo' })
  await dialog.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  await dialog.getByLabel('Confermo collaborazione, portata e presupposti narrativi').check()
  return dialog
}
const pcs = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))

test('Aiuto: anteprima, pagamento all’aiutante, un evento e popup accessibile desktop', async ({ page }, info) => {
  const d = await open(page)
  await d.getByLabel('Speranza 1', { exact: true }).fill('3')
  await d.getByLabel('Paura 1', { exact: true }).fill('8')
  await d.getByLabel(/Aiuto d6 · valore al tavolo/).fill('5')
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata' }).click()
  await expect(d.getByText('Leader: 16', { exact: true })).toBeVisible()
  expect((await pcs(page)).map((p: { hope: number }) => p.hope)).toEqual([4, 4])
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await d.getByRole('heading', { name: 'Cooperazione al tavolo', exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`cooperazione-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await d.getByRole('button', { name: 'Conferma esito e paga i costi' }).click()
  expect((await pcs(page)).map((p: { hope: number }) => p.hope)).toEqual([4, 3])
  await expect(d.getByRole('button', { name: 'Esito applicato una sola volta' })).toBeDisabled()
  const logs = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!).filter((l: { data?: { roll?: unknown } }) => l.data?.roll).length)
  expect(logs).toBe(1)
  await page.keyboard.press('Escape')
  await expect(d).toHaveCount(0)
  await expect(page.getByRole('complementary', { name: 'Tiro di dadi' })).toBeVisible()
})

test('Combinato: tiene l’esito completo del partner, una sola tacca e costo solo all’iniziatore', async ({ page }) => {
  const d = await open(page)
  await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('tag')
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi').check()
  await d.getByLabel('Speranza 1', { exact: true }).fill('10'); await d.getByLabel('Paura 1', { exact: true }).fill('2')
  await d.getByLabel('Speranza 2', { exact: true }).fill('7'); await d.getByLabel('Paura 2', { exact: true }).fill('11')
  await d.getByText('Conti da avanzare una sola volta', { exact: true }).click()
  await d.getByLabel('Conto inventato', { exact: true }).check()
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata' }).click()
  await d.getByRole('radio').nth(1).check()
  await d.getByRole('button', { name: 'Conferma esito e paga i costi' }).click()
  expect((await pcs(page)).map((p: { hope: number }) => p.hope)).toEqual([1, 4])
  const state = await page.evaluate(() => ({ fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!), clock: JSON.parse(localStorage.getItem('daggerheart-gm-helper:countdowns')!)[0].current, last: JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!)[0].data }))
  expect(state.fear).toBe(2); expect(state.clock).toBe(5); expect(state.last.roll).toMatchObject({ outcome: 'fear', reaction: false })
  await d.getByLabel('Danni partecipante 1', { exact: true }).fill('1'); await d.getByLabel('Danni partecipante 2', { exact: true }).fill('2')
  await d.getByRole('button', { name: 'Tira i danni combinati' }).click()
  await expect(d.getByText('3 danni fisici', { exact: true })).toBeVisible()
})

test('Gruppo: i gregari tirano reazioni, il fallimento modifica il leader senza generare Paura aggiuntiva', async ({ page }) => {
  const d = await open(page)
  await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('group')
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi').check()
  await d.getByLabel('Speranza 1', { exact: true }).fill('8'); await d.getByLabel('Paura 1', { exact: true }).fill('7')
  await d.getByLabel('Speranza 2', { exact: true }).fill('1'); await d.getByLabel('Paura 2', { exact: true }).fill('2')
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata' }).click()
  await expect(d.getByText('Leader: 14', { exact: true })).toBeVisible()
  await d.getByRole('button', { name: 'Conferma esito e paga i costi' }).click()
  expect((await pcs(page)).map((p: { hope: number }) => p.hope)).toEqual([5, 4])
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!))).toBe(0)
})
