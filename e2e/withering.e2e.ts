import { expect, test, type Locator, type Page } from '@playwright/test'

const owner = 'Viandante inventato'
const label = 'La fonte è un avversario o ambiente Avvizzito'
async function seed(page: Page, options: { tokens?: number; hp?: number; scars?: number; hope?: number; combat?: boolean; frame?: string; missing?: boolean; guardian?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((options) => {
    const key = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const armor = { id: 'armor', name: 'Armatura inventata', source: 'custom', tier: 1, baseScore: 3, baseMajor: 4, baseSevere: 9, feature: '' }
    const pc = { ...base, id: 'p', name: 'Viandante inventato', classId: 'warrior', subclass: '', subclassStage: 'foundation', coreRules: 'manual', level: 3, hpMax: 6, hpMarked: options.hp ?? 1, stressMax: 6, stressMarked: 2, hope: options.hope ?? 6, scars: options.scars ?? 0, armor, armorMarked: 0, dead: false, unconscious: false, beastform: null, companion: null, effects: [], classState: {}, domainCards: [], hf: {}, resources: [] }
    const other = { ...pc, id: 'g', name: 'Protettore inventato', hpMarked: 0, scars: 0, classId: options.guardian ? 'guardian' : 'wizard', subclass: options.guardian ? 'Valoroso' : '', subclassStage: 'mastery' }
    const template = { id: 'enemy', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', activationLimit: 3, difficulty: 12, major: 5, severe: 10, hp: 6, stress: 6, atk: 0, damage: '25', damageType: 'phy', range: 'Melee', description: 'Descrizione originale inventata.', motives: '', attackName: 'Colpo inventato', experiences: [], features: [] }
    const enemy = { id: 'a', label: 'Nemico inventato', template, hpMarked: 0, stressMarked: 0, tokens: 0, acted: false, defeated: false, conditions: [], notes: 'PRIVATO: corruzione inventata' }
    const campaign = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    campaign.frame = { id: options.frame ?? 'imp-frame-la-selva-avvizzente', name: 'La Selva Avvizzente', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    campaign.notes = 'PRIVATO: corruzione inventata'
    campaign.trackers = options.missing ? [] : [{ id: 'w', name: 'Gettoni Avvizzimento', perPc: true, value: 0, pcValues: { p: options.tokens ?? 2, g: 4 }, min: 0, max: null, sessionReset: 'clearToFear', note: 'Nota originale inventata' }]
    localStorage.setItem(`${key}pcs`, JSON.stringify([pc, other])); localStorage.setItem(`${key}campaign`, JSON.stringify(campaign))
    localStorage.setItem(`${key}combat`, JSON.stringify(options.combat === false ? null : { id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [enemy] }))
    localStorage.setItem(`${key}fear`, '4'); localStorage.setItem(`${key}lastRoll`, 'null'); localStorage.setItem(`${key}log`, '[]')
  }, options)
  await page.goto('/#/sessione'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => {
  const key = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${key}pcs`)!), campaign: JSON.parse(localStorage.getItem(`${key}campaign`)!), combat: JSON.parse(localStorage.getItem(`${key}combat`)!), fear: Number(localStorage.getItem(`${key}fear`)), lastRoll: JSON.parse(localStorage.getItem(`${key}lastRoll`)!), log: JSON.parse(localStorage.getItem(`${key}log`)!) }
})
async function open(page: Page, armor = false) {
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: owner, exact: true }) })
  await card.getByRole('button', { name: 'Subisce danni', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: `Danni a ${owner}`, exact: true })
  await dialog.getByRole('spinbutton', { name: 'Danno', exact: true }).fill('25')
  await dialog.getByRole('checkbox', { name: /^Segna una Casella Armatura/ }).setChecked(armor)
  return dialog
}
async function choose(dialog: Locator, value = '12') {
  await dialog.getByRole('checkbox', { name: label, exact: true }).check()
  await dialog.getByRole('spinbutton', { name: 'Dado Paura · corruzione', exact: true }).fill(value)
}

test('danno ambientale: gettone senza cicatrice, nessun premio ordinario e persistenza fuori dallo scontro', async ({ page }, info) => {
  await seed(page, { combat: false })
  const before = await read(page), dialog = await open(page); await choose(dialog)
  expect(await read(page)).toEqual(before)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dialog.getByRole('group', { name: 'La Selva Avvizzente · corruzione', exact: true }).scrollIntoViewIfNeeded()
    await dialog.screenshot({ path: info.outputPath(`avvizzimento-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click(); await expect(dialog).toHaveCount(0)
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 4, scars: 0, hope: 6, stressMarked: 2 })
  expect(after.pcs[1]).toEqual(before.pcs[1]); expect(after.campaign.trackers[0].pcValues).toEqual({ p: 3, g: 4 })
  expect(after.fear).toBe(4); expect(after.lastRoll).toBeNull(); expect(after.combat).toBeNull()
  expect(after.log.filter((entry: { kind: string }) => entry.kind === 'roll')).toHaveLength(0)
  await page.reload(); expect(await read(page)).toEqual(after)
})

test('dado pari ai gettoni dopo l’aggiunta assegna cicatrice e azzera soltanto il destinatario', async ({ page }) => {
  await seed(page)
  const dialog = await open(page); await choose(dialog, '3')
  await expect(dialog).toContainText('Cicatrice: gettoni azzerati')
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 4, scars: 1, hope: 5 })
  expect(after.campaign.trackers[0].pcValues).toEqual({ p: 0, g: 4 }); expect(after.fear).toBe(4)
})

test('Armatura elimina il Grave e blocca tutto; deselezionare la fonte permette il danno ordinario', async ({ page }) => {
  await seed(page)
  const before = await read(page), dialog = await open(page, true); await choose(dialog)
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('danno Grave')
  expect(await read(page)).toEqual(before)
  await dialog.getByRole('checkbox', { name: label, exact: true }).uncheck()
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 3, armorMarked: 1, scars: 0 }); expect(after.campaign).toEqual(before.campaign)
})

test('ultimo PF e ultima casella Speranza restano distinti dalla decisione narrativa sulla morte', async ({ page }) => {
  await seed(page, { hp: 5, scars: 5, hope: 1 })
  const dialog = await open(page); await choose(dialog, '1')
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 6, scars: 6, hope: 0, dead: false })
  expect(after.log.some((entry: { text: string }) => entry.text.includes('il viaggio del personaggio finisce'))).toBe(true)
})

test('Protettore Fedele azzera la conferma precedente e riceve gettone e cicatrice', async ({ page }) => {
  await seed(page, { hp: 4, guardian: true })
  const dialog = await open(page); await choose(dialog, '1')
  await dialog.getByText('Protezioni e risposte al danno · core e Hope & Fear', { exact: true }).click()
  await dialog.getByRole('combobox', { name: 'Protettore Fedele · 1 Stress al Guardiano, prende tutto il danno', exact: true }).selectOption('g')
  await expect(dialog.getByRole('checkbox', { name: label, exact: true })).not.toBeChecked()
  await dialog.getByRole('checkbox', { name: /^Segna una Casella Armatura/ }).uncheck()
  await dialog.getByRole('checkbox', { name: 'Confermo portate e presupposti narrativi delle protezioni', exact: true }).check()
  await choose(dialog, '1'); await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 4, scars: 0 }); expect(after.pcs[1]).toMatchObject({ hpMarked: 3, stressMarked: 3, scars: 1, hope: 5 })
  expect(after.campaign.trackers[0].pcValues).toEqual({ p: 2, g: 0 })
})

test('annullare non tira né scrive; un risultato fuori d12 non applica neppure il danno', async ({ page }) => {
  await seed(page)
  const before = await read(page), dialog = await open(page); await choose(dialog, '13')
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('da 1 a 12'); expect(await read(page)).toEqual(before)
  await dialog.getByRole('spinbutton', { name: 'Dado Paura · corruzione', exact: true }).fill('')
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await read(page)).toEqual(before)
})

test('dado omesso si tira soltanto con Applica, una sola volta nel registro', async ({ page }) => {
  await seed(page, { tokens: 12 })
  const before = await read(page), dialog = await open(page); await choose(dialog, '')
  expect(await read(page)).toEqual(before)
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0].scars).toBe(1); expect(after.campaign.trackers[0].pcValues.p).toBe(0)
  expect(after.log.filter((entry: { text: string }) => entry.text.includes('Dado Paura'))).toHaveLength(1)
})

test('campagna modificata in un’altra finestra blocca danno, gettone e cicatrice', async ({ page }) => {
  await seed(page)
  const dialog = await open(page); await choose(dialog, '1')
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:campaign', campaign = JSON.parse(localStorage.getItem(key)!)
    campaign.trackers[0].pcValues.p = 8; localStorage.setItem(key, JSON.stringify(campaign))
  })
  const before = await read(page)
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra'); expect(await read(page)).toEqual(before)
})

test('modello diverso nasconde i controlli; tracciato mancante spiega come ripristinarlo', async ({ page }) => {
  await seed(page, { frame: 'other' })
  const first = await open(page); await expect(first.getByRole('checkbox', { name: label, exact: true })).toHaveCount(0)
  await first.getByRole('button', { name: 'Annulla', exact: true }).click()
  await seed(page, { missing: true })
  const dialog = await open(page); await expect(dialog.getByRole('checkbox', { name: label, exact: true })).toBeDisabled()
  await expect(dialog).toContainText('Verifica gli strumenti della campagna')
})

test('Undo ripristina danno, cicatrice, Speranza, gettoni e ricevuta; nessuna nota privata sullo schermo giocatori', async ({ page, context }) => {
  await seed(page)
  const before = await read(page), dialog = await open(page); await choose(dialog, '1')
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click(); await expect(dialog).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).pcs).toEqual(before.pcs)
  const undone = await read(page); expect(undone.campaign).toEqual(before.campaign); expect(undone.combat).toEqual(before.combat)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('PRIVATO: corruzione inventata')
  await expect(players.getByRole('checkbox', { name: label, exact: true })).toHaveCount(0)
})

test('danno dall’attacco applica anche la corruzione e non riapre una seconda applicazione', async ({ page }) => {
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
  await choose(dialog, '3'); await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(attack.getByRole('button', { name: `Applicato a ${owner}`, exact: true })).toBeDisabled()
  const after = await read(page); expect(after.pcs[0]).toMatchObject({ hpMarked: 4, scars: 1, hope: 5 }); expect(after.campaign.trackers[0].pcValues.p).toBe(0)
})
