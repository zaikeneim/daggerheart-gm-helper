import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

/** Cinque Stendardi in Fiamme: nazioni e obiettivi inventati */
test('settimana delle nazioni: un conto per nazione, obiettivo compiuto, nuovo obiettivo e limiti', async ({ page }) => {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:campaign'
    const c = JSON.parse(localStorage.getItem(key)!)
    c.factions = [{ id: 'f1', name: 'Corvia', note: '' }, { id: 'f2', name: 'Marea', note: '' }]
    localStorage.setItem(key, JSON.stringify(c))
    const base = { mode: 'standard', kind: 'normal', longTerm: false, beats: {}, triggeredTimes: 0 }
    localStorage.setItem('daggerheart-gm-helper:countdowns', JSON.stringify([
      { ...base, id: 'a', name: 'Corvia: obiettivo maggiore', start: 10, current: 7, trigger: 'Corvia unifica le valli' },
      { ...base, id: 'b', name: 'Corvia: strade', start: 4, current: 1, trigger: 'Corvia collega i villaggi' },
      { ...base, id: 'c', name: 'Marea: obiettivo maggiore', start: 10, current: 10, trigger: 'Marea domina i mari' },
    ]))
  })
  await page.goto('/#/campagna/strumenti')
  await page.reload()

  const panel = page.locator('details', { has: page.getByText('Settimana delle nazioni') })
  await panel.locator('summary').click()
  await expect(panel).toContainText('2 nazioni con obiettivi')
  const corvia = panel.getByRole('group', { name: 'Corvia' })
  await corvia.getByRole('radio', { name: /strade · 1\/4/ }).check()
  await panel.getByRole('group', { name: 'Marea' }).getByRole('radio', { name: /obiettivo maggiore · 10\/10/ }).check()
  await panel.getByRole('button', { name: 'Settimana in gioco: avanza i conti scelti' }).click()
  await expect(panel.getByRole('status')).toContainText('Obiettivi compiuti: Corvia: strade')
  await expect(corvia.getByRole('radio', { name: /strade · 0\/4 · secondario · compiuto/ })).toBeDisabled()
  await expect(panel.getByRole('group', { name: 'Marea' })).toContainText('9/10')

  // nuovo obiettivo secondario al posto di quello compiuto; un secondo principale è rifiutato
  await panel.getByRole('textbox', { name: 'Obiettivo' }).fill('Mercati sul fiume')
  await panel.getByRole('button', { name: 'Nuovo obiettivo' }).click()
  await expect(corvia).toContainText('obiettivo secondario — Mercati sul fiume · 4/4')
  await panel.getByRole('combobox', { name: 'Tipo di obiettivo' }).selectOption('main')
  await panel.getByRole('textbox', { name: 'Obiettivo' }).fill('Seconda capitale')
  await panel.getByRole('button', { name: 'Nuovo obiettivo' }).click()
  await expect(panel.getByRole('status')).toContainText('Corvia ha già un obiettivo principale in corso')

  const log = await page.evaluate(() => localStorage.getItem('daggerheart-gm-helper:log') ?? '')
  expect(log).toContain('Settimana in gioco · Corvia: strade: 1 → 0 — SCATTATO: Corvia collega i villaggi')

  await page.addScriptTag({ content: await readFile(new URL('../scripts/ux-audit.js', import.meta.url), 'utf8') })
  const audit = await page.evaluate(() => (window as unknown as { uxAudit: () => Record<string, unknown> }).uxAudit())
  expect(audit, JSON.stringify(audit)).toMatchObject({ piuLargaDelloSchermo: false, testoSotto12px: 0, contrastoBasso: [], senzaNome: [] })
})
