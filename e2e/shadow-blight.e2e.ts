import { expect, test } from '@playwright/test'
test('Piagato: 18 solo nel contesto confermato, conservato dal rilancio senza nuove attivazioni', async ({ page, context }, info) => {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', base = JSON.parse(localStorage.getItem(key)!)[0]
    localStorage.setItem(key, JSON.stringify([{ ...base, id: 'p', name: 'Eroe inventato', classId: 'wizard', subclass: 'Scuola della Guerra', evasionBonus: 30, hope: 6, notes: 'GM_ONLY eroe' }]))
    const template = { id: 't', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: 'd6', damageType: 'phy', range: 'Close', description: 'GM_ONLY nemico', motives: '', attackName: 'Attacco originale', experiences: [], features: [{ name: 'Piagato dall’Ombra', kind: 'Passive', text: 'Segnaposto originale: contesto confermato dal GM.' }] }
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'c', name: 'Prova originale', startedAt: 0, gmActivations: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: 'GM_ONLY appunti' }] }))
    localStorage.setItem('daggerheart-gm-helper:fear', '4')
  })
  await page.goto('/#/scontro'); await page.reload()
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Nemico inventato', exact: true }) })
  const d = page.getByRole('dialog', { name: 'Nemico inventato attacca', exact: true })
  const open = async () => { await card.getByRole('button', { name: 'Attacca', exact: true }).click(); await d.getByLabel('Dado attacco tirato al tavolo', { exact: true }).check(); await d.getByLabel('Dado attacco', { exact: true }).fill('18') }
  await open(); await d.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await expect(d.getByText(/Eroe inventato: mancato · Evasione/)).toBeVisible()
  await expect(d.getByRole('button', { name: /^Tira danni/ })).toHaveCount(0)
  await d.getByLabel('Chiudi', { exact: true }).click(); await page.getByRole('button', { name: 'Nuovo turno GM', exact: true }).click()
  await open(); await d.getByText('Caratteristica, costi e danni', { exact: true }).click()
  const flag = d.getByLabel('Confermo Piagato dall’Ombra e contesto piagato · critico 18–20', { exact: true })
  await flag.check(); await d.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await expect(d.getByText(/Eroe inventato: colpito · Evasione/)).toBeVisible()
  const damage = d.getByRole('button', { name: 'Tira danni d6 (critico: massimo + tiro)', exact: true })
  await expect(damage).toBeVisible()
  // Cambiare la scelta per il prossimo tiro non riscrive il contesto del tiro mostrato.
  await flag.uncheck(); await d.getByRole('button', { name: 'Reazioni al tiro · difese e rilanci…', exact: true }).click()
  const reaction = page.getByRole('dialog', { name: 'Reazioni al tiro dell’avversario', exact: true })
  await reaction.getByRole('combobox').selectOption('p:wizard-attack')
  await reaction.getByLabel('Dadi attacco del rilancio · vuoto per tirare nell’app', { exact: true }).fill('18')
  await reaction.getByLabel('Confermo colpo, portata e descrizione della reazione', { exact: true }).check()
  await reaction.getByRole('button', { name: 'Paga e risolvi la reazione', exact: true }).click()
  await expect(damage).toBeVisible(); await expect(d.getByText(/Eroe inventato: colpito · Evasione/)).toBeVisible()
  const state = await page.evaluate(() => ({ pc: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0], combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!), fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!) }))
  expect(state.pc.hope).toBe(3); expect(state.fear).toBe(4); expect(state.combat.adversaries[0].activations).toBe(1)
  await damage.click(); await expect(d.getByText(/6 \(crit\)/)).toBeVisible()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.getByRole('heading', { name: 'Nemico inventato attacca', exact: true }).scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath(`piagato-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})
