import { expect, test, type Locator, type Page } from '@playwright/test'

const owner = 'Juggernaut inventato'
const label = 'Non è Ancora Finita'
async function seed(page: Page, options: { stress?: number; hp?: number; hope?: number; scars?: number; stage?: string; wolf?: boolean; combat?: boolean } = {}) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((options) => {
    const key = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const pc = { ...base, id: 'p', name: 'Juggernaut inventato', classId: 'brawler', subclass: 'Juggernaut', subclassStage: options.stage ?? 'mastery', coreRules: 'manual', level: 8, hpMax: 6, hpMarked: options.hp ?? 1, stressMax: 6, stressMarked: options.stress ?? 2, hope: options.hope ?? 3, scars: options.scars ?? 0, armor: { id: 'armor', name: 'Armatura inventata', source: 'custom', tier: 1, baseScore: 3, baseMajor: 4, baseSevere: 9, feature: '' }, armorMarked: 0, dead: false, unconscious: false, beastform: null, companion: null, effects: [], classState: {}, domainCards: [], hf: options.wolf ? { transformation: 'werewolf', wolfForm: true } : {}, resources: [] }
    const other = { ...pc, id: 'q', name: 'Altro personaggio', classId: 'wizard', subclass: '', hope: 2 }
    const template = { id: 'enemy', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', activationLimit: 3, difficulty: 12, major: 5, severe: 10, hp: 6, stress: 6, atk: 0, damage: '25', damageType: 'phy', range: 'Melee', description: 'Descrizione originale inventata.', motives: '', attackName: 'Colpo inventato', experiences: [], features: [] }
    const enemy = { id: 'a', label: 'Nemico inventato', template, hpMarked: 0, stressMarked: 0, tokens: 0, acted: false, defeated: false, conditions: [], notes: 'PRIVATO: Non è Ancora Finita' }
    const campaign = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    campaign.notes = 'PRIVATO: Non è Ancora Finita'
    localStorage.setItem(`${key}pcs`, JSON.stringify([pc, other])); localStorage.setItem(`${key}campaign`, JSON.stringify(campaign))
    localStorage.setItem(`${key}combat`, JSON.stringify(options.combat === false ? null : { id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [enemy] }))
    localStorage.setItem(`${key}fear`, '4'); localStorage.setItem(`${key}lastRoll`, 'null'); localStorage.setItem(`${key}log`, '[]')
  }, options)
  await page.goto('/#/sessione'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => {
  const key = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${key}pcs`)!), combat: JSON.parse(localStorage.getItem(`${key}combat`)!), fear: Number(localStorage.getItem(`${key}fear`)), lastRoll: JSON.parse(localStorage.getItem(`${key}lastRoll`)!), log: JSON.parse(localStorage.getItem(`${key}log`)!) }
})
async function open(page: Page, armor = false) {
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: owner, exact: true }) })
  await card.getByRole('button', { name: 'Subisce danni', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: `Danni a ${owner}`, exact: true })
  await dialog.getByRole('spinbutton', { name: 'Danno', exact: true }).fill('25')
  await dialog.getByRole('checkbox', { name: /^Segna una Casella Armatura/ }).setChecked(armor)
  await dialog.getByText('Protezioni e risposte al danno · core e Hope & Fear', { exact: true }).click()
  return dialog
}
async function choose(dialog: Locator, choice = 'hope') {
  await dialog.getByRole('combobox', { name: label, exact: true }).selectOption(choice)
  await dialog.getByRole('checkbox', { name: 'Confermo portate e presupposti narrativi delle protezioni', exact: true }).check()
}

test('danno ambientale fuori dallo scontro: scelta esclusiva, anteprima pura e premio persistente', async ({ page }, info) => {
  await seed(page, { combat: false })
  const before = await read(page), dialog = await open(page)
  await choose(dialog, 'stress'); await choose(dialog)
  expect(await read(page)).toEqual(before)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dialog.getByRole('group', { name: `${label} · Juggernaut`, exact: true }).scrollIntoViewIfNeeded()
    await dialog.screenshot({ path: info.outputPath(`non-ancora-finita-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 4, hope: 4, stressMarked: 2, resources: [] })
  expect(after.pcs[1]).toEqual(before.pcs[1]); expect(after.combat).toBeNull(); expect(after.fear).toBe(4); expect(after.lastRoll).toBeNull()
  expect(after.log.filter((entry: { kind: string }) => entry.kind === 'roll')).toHaveLength(0)
  await page.reload(); expect(await read(page)).toEqual(after)
})

test('Armatura rende il danno Maggiore e blocca il premio; deselezionarlo conserva il danno ordinario', async ({ page }) => {
  await seed(page)
  const before = await read(page), dialog = await open(page, true)
  await choose(dialog); await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('richiede danno Grave')
  expect(await read(page)).toEqual(before)
  await choose(dialog, ''); await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  expect((await read(page)).pcs[0]).toMatchObject({ hpMarked: 3, hope: 3, stressMarked: 2, armorMarked: 1 })
})

test('ultimo PF e Cicatrici rispettano il massimo di Speranza', async ({ page }) => {
  await seed(page, { hp: 5, hope: 4, scars: 2 })
  const dialog = await open(page); await choose(dialog)
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  expect((await read(page)).pcs[0]).toMatchObject({ hpMarked: 6, hope: 4 })
})

test('Occhio per Occhio paga prima del recupero e causa una sola Furia', async ({ page }) => {
  await seed(page, { stress: 5, wolf: true })
  const before = await read(page), dialog = await open(page)
  await dialog.getByRole('combobox', { name: 'Attaccante · per risposte elementali', exact: true }).selectOption('a')
  await dialog.getByRole('checkbox', { name: 'L’attaccante è in Mischia con il destinatario effettivo', exact: true }).check()
  await dialog.getByRole('checkbox', { name: 'Occhio per Occhio · 1 Stress · una volta per riposo', exact: true }).check()
  await choose(dialog, 'stress'); expect(await read(page)).toEqual(before)
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 4, hope: 3, stressMarked: 5, hf: { wolfForm: false } })
  expect(after.combat.adversaries[0].hpMarked).toBe(3)
  expect(after.log.filter((entry: { text: string }) => entry.text.includes('Furia Ululante'))).toHaveLength(1)
})

test('Specializzazione non mostra Maestria; annullare una scelta valida conserva tutto', async ({ page }) => {
  await seed(page, { stage: 'specialization' })
  const first = await open(page)
  await expect(first.getByRole('combobox', { name: label, exact: true })).toHaveCount(0)
  await first.getByRole('button', { name: 'Annulla', exact: true }).click()
  await seed(page)
  const before = await read(page), dialog = await open(page)
  await choose(dialog, 'stress'); await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await read(page)).toEqual(before)
})

test('salvataggio concorrente blocca danno e premio senza sovrascrivere i dati', async ({ page }) => {
  await seed(page)
  const dialog = await open(page); await choose(dialog)
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[0].hope = 1; localStorage.setItem(key, JSON.stringify(pcs))
  })
  const before = await read(page)
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(before)
})

test('Undo ripristina PF e premio insieme; controlli e note private non compaiono sullo schermo giocatori', async ({ page, context }) => {
  await seed(page)
  const before = await read(page), dialog = await open(page); await choose(dialog, 'stress')
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect((await read(page)).pcs[0]).toMatchObject({ hpMarked: 4, stressMarked: 1 })
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).pcs).toEqual(before.pcs)
  expect((await read(page)).combat).toEqual(before.combat)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('PRIVATO: Non è Ancora Finita')
  await expect(players.getByRole('combobox', { name: label, exact: true })).toHaveCount(0)
})

test('il dialogo dell’attacco applica danno e premio una sola volta', async ({ page }) => {
  await seed(page); await page.goto('/#/scontro')
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Nemico inventato', exact: true }) })
  await card.getByRole('button', { name: 'Attacca', exact: true }).click()
  const attack = page.getByRole('dialog', { name: 'Nemico inventato attacca', exact: true })
  await attack.getByRole('combobox', { name: 'Bersaglio', exact: true }).selectOption('p')
  await attack.getByRole('checkbox', { name: 'Dado attacco tirato al tavolo', exact: true }).check()
  await attack.getByLabel('Dado attacco', { exact: true }).fill('18')
  await attack.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await attack.getByRole('button', { name: 'Tira danni 25', exact: true }).click()
  await attack.getByRole('button', { name: `Applica a ${owner}`, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: `Danni a ${owner}`, exact: true })
  await dialog.getByRole('checkbox', { name: /^Segna una Casella Armatura/ }).uncheck()
  await dialog.getByText('Protezioni e risposte al danno · core e Hope & Fear', { exact: true }).click()
  await choose(dialog); await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(attack.getByRole('button', { name: `Applicato a ${owner}`, exact: true })).toBeDisabled()
  expect((await read(page)).pcs[0]).toMatchObject({ hpMarked: 4, hope: 4, stressMarked: 2 })
})
