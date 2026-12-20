import { expect, test, type Page } from '@playwright/test'

const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const errors: string[] = []
  pageErrors.set(page, errors)
  page.on('pageerror', (error) => errors.push(error.message))
})
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

/** Una Guardiana inventata, con l'app in inglese */
async function seed(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const base = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([{ ...base, id: 'g', name: 'Guardiana inventata', classId: 'guardian', subclass: 'Valoroso', hope: 3 }]))
    localStorage.setItem('cuore-della-tavola:lingua', 'en')
  })
  await page.reload()
}

test('messaggi dei moduli delle regole in inglese: azioni di classe, registro, inseguimenti', async ({ page }, info) => {
  await seed(page)

  // Azione di classe: la nota del registro viene dal modulo delle regole
  await page.goto('/#/pg/g/scheda')
  await page.getByRole('button', { name: 'Become Unstoppable' }).click()
  await expect(page.getByRole('button', { name: 'End Unstoppable' })).toBeAttached()
  await page.goto('/#/sessione')
  await expect(page.locator('ul.log')).toContainText('Guardiana inventata: Unstoppable 1/d4')

  // Inseguimento: nome predefinito, problema di convalida e nomi dei due conti collegati
  await page.goto('/#/conti')
  await page.getByRole('button', { name: 'Chases…' }).click()
  const chases = page.getByRole('dialog', { name: 'Chases · linked countdowns' })
  await chases.getByRole('button', { name: '+ New chase' }).click()
  const setup = chases.getByRole('region', { name: 'Set up chase' })
  const name = setup.getByRole('textbox', { name: 'Chase name' })
  await expect(name).toHaveValue('Chase')
  await expect(setup.getByRole('textbox', { name: 'When Progress reaches zero' })).toHaveValue('The group gets to safety.')
  await name.fill('')
  await setup.getByRole('button', { name: 'Create both countdowns' }).click()
  await expect(chases.getByText('Write a name and two ending conditions.')).toBeVisible()
  await name.fill('Fuga inventata')
  await setup.getByRole('button', { name: 'Create both countdowns' }).click()
  await expect(chases.getByRole('region', { name: 'Chase Fuga inventata' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('inseguimento-en.png'), fullPage: true })
  await chases.getByRole('button', { name: 'Close' }).first().click()
  await expect(page.getByText('Fuga inventata · Progress').first()).toBeVisible()
  await expect(page.getByText('Fuga inventata · Consequence').first()).toBeVisible()
})
