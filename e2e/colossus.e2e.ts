import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

/** Il Risveglio di Kudamat con i tracciati del modello: riposi in caccia, d12 del tavolo, colosso sconfitto */
test('indicatore, d12 per casella, Potere e colossi sconfitti, emersione a 100', async ({ page }) => {
  // un PG fa scrivere la campagna nel profilo vuoto
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.goto('/#/campagna/strumenti')
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:campaign'
    const c = JSON.parse(localStorage.getItem(key)!)
    c.trackers = [
      { id: 'p', name: 'Potere di Kudamat', value: 90, perPc: false, pcValues: {}, min: 0, max: 100, note: '', sessionReset: 'none' },
      { id: 'a', name: 'Indicatore di Accumulo', value: 1, perPc: false, pcValues: {}, min: 1, max: 4, note: '', sessionReset: 'none' },
    ]
    localStorage.setItem(key, JSON.stringify(c))
  })
  await page.reload()

  const panel = page.locator('details', { has: page.getByText('Il Risveglio di Kudamat') })
  await panel.locator('summary').click()
  await expect(panel).toContainText('Potere 90/100')
  // nell'intermezzo i riposi non segnano: prima si apre la caccia
  await panel.getByRole('button', { name: 'Un nuovo colosso è sorto: inizia la caccia' }).click()
  await panel.getByRole('button', { name: 'Riposo lungo in caccia (+2)' }).click()
  let rest = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await rest.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await rest.getByLabel('Chiudi', { exact: true }).click()
  await panel.getByRole('button', { name: 'Riposo breve in caccia (+1)' }).click()
  // quattro d12 del tavolo: il più alto (9) va al Potere, l'indicatore torna a 1
  rest = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await rest.getByRole('textbox', { name: 'd12 di Kudamat al tavolo (vuoto = app)', exact: true }).fill('3 9 2 5')
  await rest.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await rest.getByLabel('Chiudi', { exact: true }).click()
  await expect(panel).toContainText('Potere 99/100')
  await expect(panel).toContainText('Indicatore 1/4')

  await panel.getByRole('textbox', { name: 'd12 tirati al tavolo per il Potere' }).fill('4')
  await panel.getByRole('button', { name: 'Colosso sconfitto' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Conferma' }).click()
  await expect(panel).toContainText('colossi sconfitti 1/9 · intermezzo')
  await expect(panel).toContainText('Potere 100/100')
  await expect(panel.getByRole('status').first()).toContainText('Kudamat emerge')
  await expect(panel).toContainText('soglia Maggiore 50 e Grave 100')

  // diario e audit UX del pannello
  await page.goto('/#/sessione')
  await page.goto('/#/campagna/strumenti')
  await page.locator('details', { has: page.getByText('Il Risveglio di Kudamat') }).locator('summary').click()
  await page.addScriptTag({ content: await readFile(new URL('../scripts/ux-audit.js', import.meta.url), 'utf8') })
  const audit = await page.evaluate(() => (window as unknown as { uxAudit: () => Record<string, unknown> }).uxAudit())
  expect(audit, JSON.stringify(audit)).toMatchObject({ piuLargaDelloSchermo: false, testoSotto12px: 0, contrastoBasso: [], senzaNome: [] })
  const log = await page.evaluate(() => localStorage.getItem('daggerheart-gm-helper:log') ?? '')
  expect(log).toContain('Colosso sconfitto (1/9)')
})
