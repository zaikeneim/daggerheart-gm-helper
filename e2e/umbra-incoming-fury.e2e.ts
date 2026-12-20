import { expect, test, type Page } from '@playwright/test'

async function seed(page: Page, options: { kind?: 'enter' | 'redirect' | 'companion'; scars?: number; otherFrame?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ kind = 'enter', scars = 3, otherFrame = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pc = { ...base, id: 'p', name: 'Lupo inventato', level: 5, coreRules: 'manual', classId: kind === 'companion' ? 'ranger' : 'warrior', subclass: kind === 'companion' ? 'Ferale' : '', subclassStage: 'mastery', hpMax: 6, hpMarked: kind === 'redirect' ? 4 : 0, stressMax: 6, stressMarked: 5, scars, hope: 3, armor: { id: 'arm', name: 'Armatura inventata', source: 'custom', tier: 1, baseScore: 3, baseMajor: 4, baseSevere: 9, feature: '' }, hf: { transformation: 'werewolf', wolfForm: kind === 'companion' }, notes: 'GM_ONLY furia', ...(kind === 'companion' ? { companion: { name: 'Compagno inventato', species: '', experiences: [], attack: '', damageType: 'phy', stressMarked: 2, upgrades: [], viciousDie: 0, away: false } } : {}) }
    const guardian = { ...pc, id: 'g', name: 'Protettore inventato', classId: 'guardian', subclass: 'Valoroso', hpMarked: 0, scars: 2, hf: { transformation: 'werewolf', wolfForm: true } }
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: otherFrame ? 'other' : 'imp-frame-l-era-di-umbra', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    for (const [key, value] of Object.entries({ pcs: kind === 'redirect' ? [pc, guardian] : [pc], campaign, combat: null, fear: 4, log: [], lastRoll: null })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, options)
  await page.goto('/#/sessione'); await page.reload()
  await page.evaluate(() => { Math.random = () => 0 })
}
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'campaign', 'combat', 'fear', 'log', 'lastRoll'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
const card = (page: Page) => page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Lupo inventato', exact: true }) })
async function damage(page: Page, redirect = false) {
  await card(page).getByRole('button', { name: 'Subisce danni', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Danni a Lupo inventato', exact: true })
  await d.getByRole('spinbutton', { name: 'Danno', exact: true }).fill('10')
  if (redirect) {
    await d.getByText('Protezioni e risposte al danno · core e Hope & Fear', { exact: true }).click()
    await d.getByRole('combobox', { name: 'Protettore Fedele · 1 Stress al Guardiano, prende tutto il danno', exact: true }).selectOption('g')
    await d.getByLabel('Confermo portate e presupposti narrativi delle protezioni', { exact: true }).check()
  } else await d.getByLabel('Entra in Forma di Lupo (1 Stress)', { exact: true }).check()
  await d.getByLabel(/Segna una Casella Armatura/).uncheck()
  return d
}
async function companion(page: Page) {
  await card(page).getByRole('button', { name: 'Amico Fedele · prendi lo Stress…', exact: true }).click()
  return page.getByRole('alertdialog', { name: 'Amico Fedele · proteggi il compagno', exact: true })
}

test('ingresso: annullamento, totale incluso nel diario, Undo, ricarica e riservatezza', async ({ page, context }, info) => {
  await seed(page); const before = await read(page); let d = await damage(page)
  await d.getByLabel('Chiudi', { exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await damage(page); await d.getByRole('button', { name: 'Applica', exact: true }).click(); await expect(d).toHaveCount(0)
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 2, stressMarked: 6, hf: { wolfForm: false } })
  expect(after.log[0].text).toContain('Furia Ululante: 6 danni fisici (1+1+1 + 3 Cicatrici)')
  expect(after.log[0].text).toContain('non aggiungerlo nuovamente'); expect(after.log).toHaveLength(1)
  expect(after.combat).toBeNull(); expect(after.fear).toBe(before.fear); expect(after.campaign).toEqual(before.campaign); expect(after.lastRoll).toBeNull()
  const diary = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Diario', exact: true }) })
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await diary.screenshot({ path: info.outputPath(`furia-cicatrici-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await page.keyboard.press('Control+z'); expect((await read(page)).pcs).toEqual(before.pcs)
  d = await damage(page); await d.getByRole('button', { name: 'Applica', exact: true }).click(); await page.reload()
  expect((await read(page)).pcs[0]).toMatchObject({ stressMarked: 6, hf: { wolfForm: false } })
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

test('Protettore Fedele: bonus della fonte effettiva', async ({ page }) => {
  await seed(page, { kind: 'redirect', scars: 5 }); const d = await damage(page, true)
  await d.getByRole('button', { name: 'Applica', exact: true }).click(); const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 4, stressMarked: 5 }); expect(after.pcs[1]).toMatchObject({ hpMarked: 2, stressMarked: 6, hf: { wolfForm: false } })
  expect(after.log[0].text).toContain('Protettore inventato: Furia Ululante: 5 danni fisici'); expect(after.log[0].text).toContain('+2 dalle Cicatrici incluso')
})

test('Amico Fedele: annullamento, costo e uso unico, compagno preservato e Undo', async ({ page }) => {
  await seed(page, { kind: 'companion' }); const before = await read(page); let d = await companion(page)
  await d.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await companion(page); await d.getByRole('button', { name: 'Segna Stress al Ranger', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ stressMarked: 6, hf: { wolfForm: false } }); expect(after.pcs[0].companion).toEqual(before.pcs[0].companion)
  expect(after.log[0].text).toContain('Furia Ululante: 6 danni fisici'); expect(after.log).toHaveLength(1)
  await expect(card(page).getByRole('button', { name: 'Amico Fedele · prendi lo Stress…', exact: true })).toHaveCount(0)
  await page.keyboard.press('Control+z'); expect((await read(page)).pcs).toEqual(before.pcs)
})

for (const kind of ['enter', 'companion'] as const) test(`${kind}: altro modello mantiene il totale ordinario`, async ({ page }) => {
  await seed(page, { kind, otherFrame: true }); const d = kind === 'enter' ? await damage(page) : await companion(page)
  await d.getByRole('button', { name: kind === 'enter' ? 'Applica' : 'Segna Stress al Ranger', exact: true }).click()
  const after = await read(page); expect(after.log[0].text).toContain('3 danni fisici'); expect(after.log[0].text).not.toContain('Cicatrici')
})

for (const kind of ['enter', 'companion'] as const) test(`${kind}: Cicatrici non valide bloccano prima dei dadi`, async ({ page }) => {
  await seed(page, { kind, scars: 7 }); const d = kind === 'enter' ? await damage(page) : await companion(page), before = await read(page)
  await page.evaluate(() => { Math.random = () => { throw new Error('Non deve tirare') } })
  await d.getByRole('button', { name: kind === 'enter' ? 'Applica' : 'Segna Stress al Ranger', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('correggi le Cicatrici'); expect(await read(page)).toEqual(before)
})

for (const kind of ['enter', 'redirect', 'companion'] as const) test(`${kind}: campagna salvata altrove blocca prima di dadi e scritture`, async ({ page }) => {
  await seed(page, { kind }); const d = kind === 'companion' ? await companion(page) : await damage(page, kind === 'redirect')
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(k)!); c.frame.id = 'other'; localStorage.setItem(k, JSON.stringify(c)); Math.random = () => { throw new Error('Non deve tirare') } })
  const before = await read(page)
  await d.getByRole('button', { name: kind === 'companion' ? 'Segna Stress al Ranger' : 'Applica', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(before)
})
