import { expect, test, type Page } from '@playwright/test'
async function openKits(page: Page) {
  await page.goto('/#/sessione'); await page.getByRole('button', { name: 'Pacchetti scena…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Pacchetti scena · preparazione privata', exact: true })
}
async function addReminder(page: Page, title: string, text: string) {
  const d = page.getByRole('dialog', { name: 'Pacchetti scena · preparazione privata', exact: true })
  await d.getByRole('combobox', { name: 'Tipo di risorsa', exact: true }).selectOption('reminder')
  await d.getByRole('textbox', { name: 'Titolo dell’indizio o promemoria', exact: true }).fill(title)
  await d.getByRole('textbox', { name: 'Testo originale dell’indizio o promemoria', exact: true }).fill(text)
  await d.getByRole('button', { name: 'Aggiungi risorsa alla bozza', exact: true }).click()
}
async function simpleKit(page: Page) {
  const d = await openKits(page)
  await d.getByRole('button', { name: 'Nuovo pacchetto', exact: true }).click()
  await d.getByRole('textbox', { name: 'Nome del pacchetto', exact: true }).fill('Preparazione originale')
  await addReminder(page, 'Solo questo indizio', 'TESTO SELEZIONATO originale')
  await addReminder(page, 'Non stampare questo', 'PRIVATO NON SELEZIONATO')
  await d.getByRole('button', { name: 'Salva pacchetto', exact: true }).click()
  return d
}
test('pacchetto riutilizzabile, annullamento e stampa delle sole risorse scelte senza avvio automatico', async ({ page, context }, info) => {
  await page.addInitScript(() => { Reflect.set(window, 'printCalls', 0); window.print = () => Reflect.set(window, 'printCalls', Number(Reflect.get(window, 'printCalls')) + 1) })
  let d = await simpleKit(page)
  await expect(d.getByRole('button', { name: 'Anteprima di stampa selettiva…', exact: true })).toBeDisabled()
  await d.getByRole('button', { name: 'Modifica pacchetto', exact: true }).click()
  await d.getByRole('textbox', { name: 'Nome del pacchetto', exact: true }).fill('Modifica da scartare')
  await d.getByRole('button', { name: 'Annulla modifiche', exact: true }).click()
  await expect(d.getByRole('heading', { name: 'Preparazione originale', exact: true })).toBeVisible()
  await d.getByRole('checkbox', { name: 'Seleziona risorsa 1 per la stampa', exact: true }).check()
  await d.getByRole('button', { name: 'Anteprima di stampa selettiva…', exact: true }).click()
  const print = page.getByRole('dialog', { name: 'Stampa selettiva · solo GM', exact: true })
  await expect(print).toContainText('TESTO SELEZIONATO originale'); await expect(print).not.toContainText('NON SELEZIONATO')
  expect(await page.evaluate(() => Reflect.get(window, 'printCalls'))).toBe(0)
  await print.getByRole('button', { name: 'Stampa i contenuti selezionati', exact: true }).click()
  expect(await page.evaluate(() => Reflect.get(window, 'printCalls'))).toBe(1)
  const output = page.getByTestId('kit-print'); await expect(output).toContainText('TESTO SELEZIONATO originale'); await expect(output).not.toContainText('NON SELEZIONATO')
  await page.emulateMedia({ media: 'print' }); await expect(output).toBeVisible(); await page.screenshot({ path: info.outputPath('stampa-selettiva.png') }); await page.emulateMedia({ media: 'screen' })
  await print.getByRole('button', { name: 'Chiudi', exact: true }).click(); await expect(output).toHaveCount(0)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('TESTO SELEZIONATO'); await expect(players.locator('body')).not.toContainText('PRIVATO')
  await page.reload(); d = await openKits(page)
  await expect(d.getByRole('heading', { name: 'Preparazione originale', exact: true })).toBeVisible()
  await d.getByRole('button', { name: 'Salva una copia…', exact: true }).click()
  await d.getByRole('button', { name: 'Salva pacchetto', exact: true }).click()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).sceneKits)
  expect(saved).toHaveLength(2); expect(saved[0].id).not.toBe(saved[1].id)
  await d.getByRole('button', { name: 'Rimuovi pacchetto…', exact: true }).click(); await page.getByRole('button', { name: 'Rimuovi pacchetto', exact: true }).click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).sceneKits.length)).toBe(1)
})

test('scene, ambienti, incontri, indizi, carte, ritratti e audio collegati senza esecuzioni implicite', async ({ page, context }, info) => {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.goto('/#/campagna/avventura'); await page.getByRole('button', { name: 'Importa avventura…', exact: true }).first().click()
  const imp = page.getByRole('dialog', { name: 'Importa un’avventura', exact: true })
  await imp.getByText('Come preparare un file per l’import', { exact: true }).click(); await imp.getByRole('button', { name: 'Prova con l’avventura d’esempio', exact: true }).click(); await imp.getByRole('button', { name: 'Salva l’avventura', exact: true }).click(); await imp.getByRole('button', { name: 'Apri l’avventura', exact: true }).click()
  const before = await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(key)!)
    c.npcs = [{ id: 'creature', name: 'Creatura inventata privata', portraitKey: 'portrait:missing', description: 'SEGRETO scheda', motivation: '', notes: 'SEGRETO note', features: [], ally: false, shared: false, difficulty: null }]
    c.atmosphere = { moods: [{ id: 'm', name: 'Musica originale assente', musicIds: ['missing'], ambients: [], musicVolume: 1, links: [] }], links: {}, auto: { enabled: false, scene: false, combat: false, combatId: null, fear: false, fearThreshold: 8, tensionTrackId: null, rest: false, restId: null, blackout: false, deathMove: false, deathMoveTrackId: null } }
    localStorage.setItem(key, JSON.stringify(c))
    const pcsKey = 'daggerheart-gm-helper:pcs', p = JSON.parse(localStorage.getItem(pcsKey)!)[0]
    p.domainCards = [{ id: 'owned', card: { id: 'custom', source: 'custom', name: 'Carta originale del pacchetto', domain: 'Blade', level: 1, type: 'Ability', recallCost: 0, text: 'TESTO CARTA LOCALE' }, inLoadout: true, exhausted: false, tokens: 0 }]
    localStorage.setItem(pcsKey, JSON.stringify([p]))
    localStorage.setItem('daggerheart-gm-helper:countdowns', JSON.stringify([{ id: 'clock', name: 'Conto originale', current: 4, start: 4, mode: 'standard', kind: 'normal', longTerm: false, trigger: '', beats: {}, triggeredTimes: 0 }]))
    localStorage.setItem('daggerheart-gm-helper:encounters', JSON.stringify([{ id: 'plan', name: 'Incontro originale', pcCount: 1, partyTier: 1, adjustments: [], entries: [{ templateId: 'missing-original', count: 1 }], environmentId: null, notes: 'SEGRETO preparazione' }]))
    return { scene: c.adventures[0].currentSceneId, screen: localStorage.getItem('daggerheart-gm-helper:playerScreen') }
  })
  await page.reload(); const d = await openKits(page)
  await d.getByRole('button', { name: 'Nuovo pacchetto', exact: true }).click(); await d.getByRole('textbox', { name: 'Nome del pacchetto', exact: true }).fill('Scena con tutte le risorse')
  for (const kind of ['scene', 'environment', 'encounter', 'portrait', 'atmosphere', 'card', 'countdown']) {
    await d.getByRole('combobox', { name: 'Tipo di risorsa', exact: true }).selectOption(kind)
    const picker = d.getByRole('combobox', { name: 'Risorsa da aggiungere', exact: true })
    await expect(picker.locator('option')).not.toHaveCount(1)
    if (kind === 'portrait') await picker.selectOption(JSON.stringify(['npc', 'creature']))
    else await picker.selectOption({ index: 1 })
    await d.getByRole('button', { name: 'Aggiungi risorsa alla bozza', exact: true }).click()
  }
  await addReminder(page, 'Indizio del GM', 'INDIZIO ORIGINALE')
  await d.getByRole('button', { name: 'Salva pacchetto', exact: true }).click()
  const resources = d.getByRole('region', { name: 'Risorse del pacchetto', exact: true })
  await expect(resources.getByRole('article')).toHaveCount(8)
  await expect(resources).toContainText('Ritratto o file locale non disponibile')
  await expect(resources).toContainText('Riferimenti mancanti')
  await expect(resources.getByRole('button', { name: 'Riproduci questa atmosfera', exact: true })).toBeDisabled()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).adventures[0].currentSceneId)).toBe(before.scene)
  expect(await page.evaluate(() => localStorage.getItem('daggerheart-gm-helper:playerScreen'))).toBe(before.screen)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!))).toBeNull()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).sceneKits)
  expect(JSON.stringify(saved)).not.toMatch(/SEGRETO|TESTO CARTA LOCALE|gmText|features|portraitKey/)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await expect(d.getByRole('heading', { name: 'Pacchetti scena · preparazione privata', exact: true })).toBeInViewport({ ratio: 1 }); await expect(d.getByRole('button', { name: 'Chiudi', exact: true })).toBeInViewport({ ratio: 1 }); await page.screenshot({ path: info.outputPath(`pacchetto-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('SEGRETO'); await expect(players.locator('body')).not.toContainText('INDIZIO ORIGINALE')
  await page.evaluate(() => { const key = 'daggerheart-gm-helper:pcs', p = JSON.parse(localStorage.getItem(key)!)[0]; p.domainCards = []; localStorage.setItem(key, JSON.stringify([p])) }); await page.reload()
  const again = await openKits(page); await again.getByRole('checkbox', { name: 'Seleziona risorsa 6 per la stampa', exact: true }).check(); await again.getByRole('button', { name: 'Anteprima di stampa selettiva…', exact: true }).click()
  const print = page.getByRole('dialog', { name: 'Stampa selettiva · solo GM', exact: true }); await expect(print.getByRole('alert')).toContainText('non più disponibile'); await expect(print.getByRole('button', { name: 'Stampa i contenuti selezionati', exact: true })).toBeDisabled(); await expect(page.getByTestId('kit-print')).toHaveCount(0)
})

test('una preparazione modificata in un’altra finestra non viene sovrascritta dalla vecchia bozza', async ({ page, context }) => {
  const d = await simpleKit(page)
  await d.getByRole('button', { name: 'Modifica pacchetto', exact: true }).click(); await d.getByRole('textbox', { name: 'Nome del pacchetto', exact: true }).fill('Bozza obsoleta')
  const other = await context.newPage(), d2 = await openKits(other)
  await d2.getByRole('button', { name: 'Modifica pacchetto', exact: true }).click(); await d2.getByRole('textbox', { name: 'Nome del pacchetto', exact: true }).fill('Preparazione aggiornata'); await d2.getByRole('button', { name: 'Salva pacchetto', exact: true }).click()
  await d.getByRole('button', { name: 'Salva pacchetto', exact: true }).click(); await expect(d.getByRole('alert')).toContainText('altra finestra')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).sceneKits[0].name)).toBe('Preparazione aggiornata')
})
