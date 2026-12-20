import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs'
    const pc = JSON.parse(localStorage.getItem(key)!)[0]
    const card = { id: 'c1', name: 'Carta inventata attiva', domain: 'Codex', source: 'custom', level: 1, recallCost: 0, type: 'Spell', text: 'Effetto inventato per il test.' }
    Object.assign(pc, { id: 'w', name: 'Mago inventato', classId: 'wizard', subclass: 'Scuola della Conoscenza', hope: 4, domainCards: [{ id: 'owned', card, inLoadout: true, exhausted: false, tokens: 2 }], effects: [{ id: 'effect', name: 'Effetto privato inventato', source: 'Prova GM', expires: 'longRest', conditions: ['vulnerable'] }] })
    localStorage.setItem(key, JSON.stringify([pc]))
    localStorage.setItem('daggerheart-gm-helper:domainCards', JSON.stringify([{ ...card, id: 'next', name: 'Carta inventata da acquisire', level: 2 }]))
  })
  await page.goto('/#/pg/w/origini')
  await page.reload()
  await page.getByRole('button', { name: 'Origini e carte', exact: true }).click()
}

test('limiti multiuso: costi reali, esaurimento, collegamento effetti e nessuna ricarica per spostamento', async ({ page }, testInfo) => {
  await seed(page)
  await page.getByRole('button', { name: 'Limiti e costi…', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Limiti e costi · Carta inventata attiva', exact: true })
  await modal.getByLabel('Utilizzi massimi', { exact: true }).fill('2')
  await modal.getByLabel('Ricarica della carta', { exact: true }).selectOption('session')
  await modal.getByLabel('Costo Speranza per uso', { exact: true }).fill('1')
  await modal.getByLabel('Costo Stress per uso', { exact: true }).fill('1')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: testInfo.outputPath(`regole-carta-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await modal.getByRole('button', { name: 'Conferma limiti e costi', exact: true }).click()
  const use = page.getByRole('button', { name: 'Usa Carta inventata attiva', exact: true })
  await use.click()
  await expect(use).toBeEnabled()
  await use.click()
  await expect(use).toBeDisabled()
  await page.getByText('Effetti collegati (0)', { exact: true }).click()
  await page.getByRole('button', { name: 'Collega', exact: true }).click()
  await page.getByRole('button', { name: '→ Riserva', exact: true }).click()
  await page.reload()
  const pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  expect(pc).toMatchObject({ hope: 2, stressMarked: 2, effects: [{ cardId: 'owned', expires: 'longRest' }] })
  expect(pc.domainCards[0]).toMatchObject({ inLoadout: false, exhausted: true, tokens: 2, usage: { used: 2, refresh: 'session' } })
})

test('avanzamento: la carta selezionata viene acquisita insieme al livello', async ({ page }, testInfo) => {
  await seed(page)
  await page.getByRole('button', { name: 'Sali di livello', exact: true }).click()
  const modal = page.getByRole('dialog', { name: /livello 1 → 2/ })
  await modal.getByLabel('+1 casella Punti Ferita', { exact: false }).check()
  await modal.getByLabel('+1 casella Stress', { exact: false }).check()
  await expect(modal.getByRole('button', { name: 'Sali al livello 2', exact: true })).toBeDisabled()
  await modal.getByLabel('Carta dominio 1', { exact: true }).selectOption('next')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await modal.getByLabel('Carta dominio 1', { exact: true }).scrollIntoViewIfNeeded(); await page.screenshot({ path: testInfo.outputPath(`carte-livello-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await modal.getByRole('button', { name: 'Sali al livello 2', exact: true }).click()
  const pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  expect(pc.level).toBe(2)
  expect(pc.domainCards.map((d: { card: { id: string } }) => d.card.id)).toEqual(['c1', 'next'])
  expect(pc.pendingDomainChoices).toEqual([])
})

test('avanzamento rinviato: scelta dovuta persistente e acquisibile una volta', async ({ page }) => {
  await seed(page)
  await page.getByRole('button', { name: 'Sali di livello', exact: true }).click()
  const modal = page.getByRole('dialog', { name: /livello 1 → 2/ })
  await modal.getByLabel('+1 casella Punti Ferita', { exact: false }).check()
  await modal.getByLabel('+1 casella Stress', { exact: false }).check()
  await modal.getByLabel('Scegli più tardi le carte mancanti').check()
  await modal.getByRole('button', { name: 'Sali al livello 2', exact: true }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Origini e carte', exact: true }).click()
  await page.getByRole('button', { name: 'Scegli la carta dovuta…', exact: true }).click()
  const picker = page.getByRole('dialog', { name: 'Nuova carta per Mago inventato', exact: true })
  await picker.getByRole('button', { name: 'Scegli', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Scegli la carta dovuta…', exact: true })).toHaveCount(0)
  const pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  expect(pc.pendingDomainChoices).toEqual([])
  expect(pc.domainCards).toHaveLength(2)
})
