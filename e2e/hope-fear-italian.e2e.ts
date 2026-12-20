import { expect, test, type Page } from '@playwright/test'
async function seed(page: Page, kind: 'warlock' | 'assassin' | 'witch', subclass: string) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(({ kind, subclass }) => {
    const pc = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([{ ...pc, id: 'hf', name: 'Eroe inventato', classId: kind, subclass, level: 8, subclassStage: 'foundation', hf: { favor: 3 } }]))
  }, { kind, subclass })
  await page.goto('/#/pg/hf'); await page.reload()
}

test('nomi ufficiali e Patto precedente conservano accesso, costi e stato', async ({ page }, info) => {
  await seed(page, 'warlock', "Patto dell'Eterno")
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  await page.getByRole('button', { name: 'Manto (1 Favore)', exact: true }).click()
  expect((await read()).hf).toMatchObject({ favor: 3 })
  await page.getByRole('alertdialog').getByRole('button', { name: 'Conferma presupposti e costo', exact: true }).click()
  expect((await read()).hf).toMatchObject({ favor: 2, mantle: true })
  await page.getByRole('combobox', { name: 'Sottoclasse', exact: true }).selectOption("Patto dell'Infinito")
  await expect(page.getByRole('button', { name: 'Manto attivo', exact: true })).toBeVisible()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`hf-italiano-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await page.reload()
  expect((await read()).subclass).toBe("Patto dell'Infinito")
  expect((await read()).hf).toMatchObject({ favor: 2, mantle: true })
})

test('Carnefici e Luna rispettano lo stadio realmente acquisito', async ({ page }) => {
  await seed(page, 'assassin', 'Gilda dei Giustizieri')
  const tabs = page.getByRole('group', { name: 'Sezioni della scheda di Eroe inventato', exact: true })
  await tabs.getByRole('button', { name: 'Hope & Fear', exact: true }).click()
  await expect(page.getByText(/Marchiato a Morte: \+4d6/)).toBeVisible()
  await tabs.getByRole('button', { name: 'Scheda', exact: true }).click()
  await page.getByRole('combobox', { name: 'Stadio della sottoclasse', exact: true }).selectOption('mastery')
  await tabs.getByRole('button', { name: 'Hope & Fear', exact: true }).click()
  await expect(page.getByText(/Marchiato a Morte: \+4d8/)).toBeVisible()
  await tabs.getByRole('button', { name: 'Scheda', exact: true }).click()
  await page.getByRole('combobox', { name: 'Classe', exact: true }).selectOption('witch')
  await page.getByRole('combobox', { name: 'Sottoclasse', exact: true }).selectOption('Strega Lunare')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0].spellcastTrait)).toBe('instinct')
  await page.getByRole('combobox', { name: 'Stadio della sottoclasse', exact: true }).selectOption('foundation')
  await expect(page.getByLabel('Fase lunare', { exact: true })).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Stadio della sottoclasse', exact: true }).selectOption('mastery')
  await expect(page.getByLabel('Fase lunare', { exact: true })).toBeVisible()
})
