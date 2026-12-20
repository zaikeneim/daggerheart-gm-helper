import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

/** Modulo «La Scheda Madre»: dati inventati, nessun potenziamento del libro */
test('quantum, rottami dal tavolo, progetto del GM, creazione e caselle dell’Ikonis', async ({ page }) => {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.getByLabel('Nome').fill('Tecnomante inventata')
  await page.goto('/#/campagna/strumenti')

  const module = page.locator('details', { has: page.getByText('Modulo La Scheda Madre') })
  await module.locator('summary').click()
  await module.getByRole('checkbox', { name: /Attiva le regole della Scheda Madre/ }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Attiva modulo' }).click()

  const sheet = page.getByRole('region', { name: 'Scheda Madre di Tecnomante inventata' })
  await expect(sheet).toContainText('5 quantum')

  // progetto scritto dal GM
  await module.getByRole('textbox', { name: 'Nome del progetto' }).fill('Lama ronzante inventata')
  await module.getByRole('textbox', { name: 'Costo in rottami' }).fill('Cavo 2, Argento 1')
  await module.getByRole('button', { name: 'Aggiungi progetto' }).click()

  // recupero: due Frammenti e un Metallo tirati al tavolo
  await module.getByRole('combobox', { name: 'Residui nello scontro' }).selectOption('some')
  await module.getByRole('combobox', { name: 'Difficoltà dello scontro' }).selectOption('normal')
  await module.getByRole('textbox', { name: 'Tecnomante inventata: dadi di Frammenti tirati al tavolo' }).fill('3 3')
  await module.getByRole('textbox', { name: 'Tecnomante inventata: dadi di Metalli tirati al tavolo' }).fill('6')
  await module.getByRole('button', { name: 'Recupera · Tecnomante inventata' }).click()
  await expect(sheet).toContainText('Cavo 2')
  await expect(sheet).toContainText('Argento 1')

  await sheet.getByRole('combobox', { name: 'Progetto da costruire per Tecnomante inventata' }).selectOption({ label: 'Lama ronzante inventata · rango 1 · Cavo 2, Argento 1' })
  await sheet.getByRole('button', { name: 'Crea (mossa d’interludio)' }).click()
  const rest = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await rest.getByRole('checkbox', { name: 'Confermo accesso al Reticolo per Tecnomante inventata tramite briglia o altri mezzi', exact: true }).check()
  await rest.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await rest.getByLabel('Chiudi', { exact: true }).click()
  await expect(sheet).toContainText('Potenziamenti installati 0/2 (rango 1)')
  await sheet.getByRole('checkbox', { name: 'Confermo che Tecnomante inventata si trova durante un interludio per scambiare potenziamenti', exact: true }).check()
  await sheet.getByRole('checkbox', { name: 'Lama ronzante inventata' }).check()
  await expect(sheet).toContainText('Potenziamenti installati 1/2 (rango 1)')
  await expect(sheet).toContainText('Nessun rottame.')

  // baracca: vendita senza scorte, acquisto solo dopo il tiro delle scorte
  await module.getByRole('combobox', { name: 'Rottame' }).selectOption({ label: 'Ingranaggio · 1 quantum' })
  await module.getByRole('button', { name: 'Compra' }).click()
  await expect(module.getByRole('alert')).toContainText('scorte')
  await module.getByRole('button', { name: 'Tira le scorte di oggi' }).click()
  await module.getByRole('button', { name: 'Compra' }).click()
  await expect(sheet).toContainText('4 quantum')
  await expect(sheet).toContainText('Ingranaggio 1')

  // tutto resta dopo la ricarica
  await page.reload()
  await page.locator('details', { has: page.getByText('Modulo La Scheda Madre') }).locator('summary').click()
  await expect(page.getByRole('region', { name: 'Scheda Madre di Tecnomante inventata' })).toContainText('Potenziamenti installati 1/2')

  // il pannello aperto rispetta l'audit UX: niente pagina larga, testo piccolo, contrasto basso o controlli senza nome
  await page.addScriptTag({ content: await readFile(new URL('../scripts/ux-audit.js', import.meta.url), 'utf8') })
  const audit = await page.evaluate(() => (window as unknown as { uxAudit: () => Record<string, unknown> }).uxAudit())
  expect(audit, JSON.stringify(audit)).toMatchObject({ piuLargaDelloSchermo: false, testoSotto12px: 0, contrastoBasso: [], senzaNome: [] })
})
