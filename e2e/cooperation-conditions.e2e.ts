import { expect, test, type Page } from '@playwright/test'

async function setup(page: Page, air = false) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate((air) => {
    const pc = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    const a = { ...pc, id: 'a', name: 'Leader inventato', hope: 4, hpMarked: 4, classId: air ? 'druid' : 'warrior', subclass: air ? 'Custode degli Elementi' : 'Chiamata del Coraggio', subclassStage: 'specialization', classState: air ? { channel: { element: 'air' } } : {}, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 } }
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([a, { ...pc, id: 'b', name: 'Alleato inventato', hope: 4 }]))
  }, air)
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
  return d
}
test('la Sfida usa il d20 già dalla Specializzazione nel Tiro di Gruppo', async ({ page }, info) => {
  const d = await setup(page)
  await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('group')
  await d.getByLabel('Raccogliere la Sfida 1 · Dado Speranza d20', { exact: true }).check()
  await d.getByLabel('Speranza 1', { exact: true }).fill('19'); await d.getByLabel('Paura 1', { exact: true }).fill('3')
  await expect(d.getByLabel('Speranza 1', { exact: true })).toHaveAttribute('max', '20')
  await d.getByLabel('Speranza 2', { exact: true }).fill('10'); await d.getByLabel('Paura 2', { exact: true }).fill('2')
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
  await expect(d.getByText(/Speranza 19, Paura 3/)).toBeVisible()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.getByRole('heading', { name: 'Cooperazione al tavolo', exact: true }).scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath(`cooperazione-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
  const values = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))
  expect(values.map((p: { hope: number }) => p.hope)).toEqual([5, 4])
})
test('Aria e svantaggio si annullano prima di Aiuto, con esclusione esplicita per bonus già contati', async ({ page }) => {
  const d = await setup(page, true)
  await d.getByLabel('Speranza 1', { exact: true }).fill('8'); await d.getByLabel('Paura 1', { exact: true }).fill('3')
  await d.getByLabel('Svantaggi 1', { exact: true }).fill('1')
  await d.getByLabel(/Aiuto d6 · valore al tavolo/).fill('4')
  await expect(d.getByLabel(/Vantaggi di classe 1: Incarnazione di Aria/)).toBeChecked()
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
  await expect(d.getByText('Leader: 15', { exact: true })).toBeVisible()
  await d.getByLabel(/Vantaggi di classe 1: Incarnazione di Aria/).uncheck()
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
  await expect(d.getByText('Leader: 11', { exact: true })).toBeVisible()
  await d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
  const values = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))
  expect(values.map((p: { hope: number }) => p.hope)).toEqual([5, 3])
})
