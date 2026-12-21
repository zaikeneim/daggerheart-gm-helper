import { expect, test, type Page } from '@playwright/test'
import { liveConsole, readLiveGame, seedLiveTable } from './live-fixture.ts'

async function seedCards(page: Page) {
  await seedLiveTable(page)
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    Object.assign(pcs[0], { classId: 'wizard', subclass: 'Scuola della Conoscenza', level: 5, hope: 6, domainCards: [
      { id: 'flight', card: { id: 'flight-source', name: 'Volare', domain: 'Arcana', level: 3, type: 'Spell', recallCost: 1, text: 'Testo sintetico per la prova.', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 },
      { id: 'reaction', card: { id: 'reaction-source', name: 'Contromagia', domain: 'Arcana', level: 3, type: 'Spell', recallCost: 1, text: 'Testo sintetico per la prova.', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 },
      { id: 'homebrew', card: { id: 'homebrew-source', name: 'Carta sintetica riservata', domain: 'Grace', level: 1, type: 'Ability', recallCost: 0, text: 'Una capacità narrativa inventata.', source: 'custom' }, inLoadout: false, exhausted: false, tokens: 0 },
    ] })
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  await page.reload()
  await page.getByRole('button', { name: /^PG sintetico 1 PF/ }).click()
  return page.getByRole('region', { name: 'Dettagli attore' })
}

test('carta guidata inline: fonte precompilata, effetto esistente, sospensione e filtro degli effetti in corso', async ({ page }) => {
  const inspector = await seedCards(page)
  const before = await readLiveGame(page)
  await inspector.getByRole('button', { name: 'Volare', exact: true }).click()
  const console = liveConsole(page)
  await console.getByRole('button', { name: 'Usa carta…', exact: true }).click()
  const card = console.getByRole('region', { name: 'Usa Volare', exact: true })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await readLiveGame(page)).toEqual(before)
  await card.getByRole('combobox', { name: /^Esito del tiro risolto al tavolo/ }).selectOption('success')
  await card.getByRole('checkbox', { name: /^Confermo portate/ }).check()
  await card.getByRole('button', { name: 'Conferma azione della carta', exact: true }).click()
  await expect(card).toContainText('Volare attivo · 2 gettoni')
  const after = await readLiveGame(page)
  expect(after.pcs[0].coreCards.ongoing).toEqual(expect.arrayContaining([expect.objectContaining({ cardId: 'flight', kind: 'flight', tokens: 2 })]))
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
  await expect(card).toContainText('Volare attivo · 2 gettoni')
  expect(await readLiveGame(page)).toEqual(after)
  await console.getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await inspector.getByRole('button', { name: 'Abilità', exact: true }).click()
  await console.getByRole('combobox', { name: 'Mostra carte', exact: true }).selectOption('ongoing')
  await expect(console.getByText('Volare · Dotazione', { exact: true })).toBeVisible()
  await expect(console.getByText('Contromagia · Dotazione', { exact: true })).toBeHidden()
})

test('catalogo carte: ricerca, riserva e reazioni note senza interpretare testo homebrew', async ({ page }) => {
  const inspector = await seedCards(page)
  const before = await readLiveGame(page)
  await inspector.getByRole('button', { name: 'Abilità', exact: true }).click()
  const console = liveConsole(page)
  await console.getByRole('combobox', { name: 'Mostra carte', exact: true }).selectOption('reaction')
  await expect(console.getByText('Contromagia · Dotazione', { exact: true })).toBeVisible()
  await expect(console.getByText('Volare · Dotazione', { exact: true })).toBeHidden()
  await console.getByRole('combobox', { name: 'Mostra carte', exact: true }).selectOption('all')
  await console.getByRole('searchbox', { name: 'Cerca nelle carte', exact: true }).fill('riservata')
  await expect(console.getByText('Carta sintetica riservata · Riserva', { exact: true })).toBeVisible()
  await console.getByRole('combobox', { name: 'Mostra carte', exact: true }).selectOption('equipped')
  await expect(console.getByRole('status')).toHaveText('Nessuna carta corrispondente.')
  expect(await readLiveGame(page)).toEqual(before)
})

test('carta narrativa: conferma unica dopo i costi manuali, nessuna riapplicazione e ricevuta al reload', async ({ page }) => {
  await seedCards(page)
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[0].hope = 5
    pcs[0].domainCards[2].inLoadout = true
    pcs[0].domainCards[2].card.name = 'Carta narrativa sintetica'
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  await page.reload()
  await page.getByRole('button', { name: /^PG sintetico 1 PF/ }).click()
  await page.getByRole('region', { name: 'Dettagli attore' }).getByRole('button', { name: 'Carta narrativa sintetica', exact: true }).click()
  const console = liveConsole(page)
  const before = await readLiveGame(page)
  await console.getByText('Risolvi al tavolo', { exact: true }).click()
  await console.getByRole('button', { name: 'Conferma capacità risolta al tavolo', exact: true }).evaluate((element) => { (element as HTMLButtonElement).click(); (element as HTMLButtonElement).click() })
  await expect(console.getByRole('status')).toContainText('Carta narrativa sintetica')
  const after = await readLiveGame(page)
  expect(after.pcs).toEqual(before.pcs)
  expect(after.fear).toBe(before.fear)
  expect(after.log.filter((entry: { id: string }) => entry.id.startsWith('manual-ability:'))).toHaveLength(1)
  await expect(console.getByRole('button', { name: 'Conferma conseguenze risolte al tavolo', exact: true })).toBeDisabled()
  await page.reload()
  await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
  await expect(console.getByRole('status')).toContainText('Carta narrativa sintetica')
  expect(await readLiveGame(page)).toEqual(after)
})
