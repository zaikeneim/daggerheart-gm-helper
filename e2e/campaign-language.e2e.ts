import { expect, test, type Page } from '@playwright/test'
import { fillField } from './fillField.ts'

const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const errors: string[] = []
  pageErrors.set(page, errors)
  page.on('pageerror', (error) => errors.push(error.message))
})
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

const key = 'daggerheart-gm-helper:'
const owner = 'Viandante inventato'

/**
 * Campagna salvata con l'app in italiano (modello della Selva Avvizzente, tracciato «Gettoni Avvizzimento»),
 * poi riaperta con l'app in inglese
 */
async function seed(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ key, owner }) => {
    const base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const pc = { ...base, id: 'p', name: owner, level: 3, hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: 2, hope: 4, scars: 0 }
    const campaign = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    campaign.frame = { id: 'imp-frame-la-selva-avvizzente', name: 'La Selva Avvizzente', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    campaign.trackers = [{ id: 'w', name: 'Gettoni Avvizzimento', perPc: true, value: 0, pcValues: { p: 1 }, min: 0, max: null, sessionReset: 'clearToFear', note: 'Nota inventata' }]
    localStorage.setItem(`${key}pcs`, JSON.stringify([pc]))
    localStorage.setItem(`${key}campaign`, JSON.stringify(campaign))
    localStorage.setItem(`${key}combat`, 'null')
    localStorage.setItem(`${key}fear`, '2')
    localStorage.setItem('cuore-della-tavola:lingua', 'en')
  }, { key, owner })
}
const read = (page: Page) => page.evaluate((key) => ({
  pcs: JSON.parse(localStorage.getItem(`${key}pcs`)!),
  campaign: JSON.parse(localStorage.getItem(`${key}campaign`)!),
  fear: Number(localStorage.getItem(`${key}fear`)),
}), key)

test('Campagna in inglese: schede, sessione zero, tabelle con effetti e tracciato salvato in italiano', async ({ page }, info) => {
  await seed(page)
  await page.goto('/#/campagna/sessione-zero')
  await page.reload()

  // Schede della Campagna raggruppate per compito
  const sections = page.getByRole('group', { name: 'Campaign sections', exact: true })
  const groups = { Play: ['Adventure', 'History', 'Calendar'], World: ['Campaign frame', 'Locations', 'Map', 'NPCs'], Preparation: ['Session zero', 'Tools'] }
  for (const [group, tabs] of Object.entries(groups)) {
    for (const name of tabs) await expect(sections.getByRole('group', { name: group, exact: true }).getByRole('button', { name, exact: true })).toBeVisible()
  }
  await expect(sections.getByRole('button', { name: 'Session zero', exact: true })).toHaveAttribute('aria-pressed', 'true')

  // Sessione zero: metodo CATS, toni proposti e strumenti di sicurezza
  await expect(page.getByRole('heading', { name: 'CATS method', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Safety at the table', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Gritty', exact: true }).click()
  await expect.poll(async () => (await read(page)).campaign.sessionZero.tones).toContain('Gritty')
  await expect(page.getByText('Open door', { exact: true })).toBeVisible()
  await expect(page.getByText('General questions', { exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('sessione-zero-en.png'), fullPage: true })

  // Strumenti: il tracciato salvato in italiano resta com'è, i testi intorno sono in inglese
  await sections.getByRole('button', { name: 'Tools', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Trackers and tokens', exact: true })).toBeVisible()
  await expect(page.getByText('Gettoni Avvizzimento', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('at the start of the session → Fear', { exact: true })).toBeVisible()

  // Tabella casuale con gli effetti scritti in inglese: [+1 Fear] si riconosce e si applica
  const tables = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Random tables', exact: true }) })
  await tables.getByRole('button', { name: '+ New', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'New table', exact: true })
  await fillField(editor.getByLabel('Name', { exact: true }), 'Presagi inventati')
  await editor.getByRole('combobox', { name: 'Die', exact: true }).selectOption('4')
  await fillField(editor.getByRole('textbox', { name: /^Entries, one per line/ }), '1-4: Un corvo inventato [+1 Fear]')
  await editor.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(editor).toHaveCount(0)
  expect((await read(page)).campaign.tables[0].entries).toEqual([{ from: 1, to: 4, text: 'Un corvo inventato', fear: 1 }])
  const card = page.locator('.card').filter({ has: page.getByText('Presagi inventati', { exact: true }) })
  await card.getByRole('button', { name: 'Roll', exact: true }).click()
  await card.getByRole('button', { name: 'Apply +1 Fear', exact: true }).click()
  await expect(card.getByRole('button', { name: 'Applied', exact: true })).toBeDisabled()
  expect((await read(page)).fear).toBe(3)
  await page.screenshot({ path: info.outputPath('strumenti-en.png'), fullPage: true })
})

test('Campagna in inglese: il tracciato «Gettoni Avvizzimento» salvato in italiano si riconosce nei danni', async ({ page }) => {
  await seed(page)
  await page.goto('/#/sessione')
  await page.reload()
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: owner, exact: true }) })
  await card.getByRole('button', { name: 'Takes damage', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: `Damage to ${owner}`, exact: true })
  await dialog.getByRole('spinbutton', { name: 'Damage', exact: true }).fill('25')
  await dialog.getByRole('checkbox', { name: /^Mark an Armor Slot/ }).setChecked(false)
  await dialog.getByRole('checkbox', { name: 'The source is a Withered adversary or environment', exact: true }).check()
  await dialog.getByRole('spinbutton', { name: 'Fear Die · corruption', exact: true }).fill('12')
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const after = await read(page)
  expect(after.campaign.trackers[0]).toMatchObject({ name: 'Gettoni Avvizzimento', pcValues: { p: 2 } })
  expect(after.pcs[0]).toMatchObject({ hpMarked: 4, scars: 0 })
})
