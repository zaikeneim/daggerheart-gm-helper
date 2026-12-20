import { expect, test, type Locator, type Page } from '@playwright/test'

const consent = 'Confermo il fallimento definitivo e che il Fardello non sia già stato risolto'
const stress = 'Fardello: segna 1 Stress'
const fear = 'Fardello: il GM guadagna 1 Paura'
const strikeConsent = 'Confermo che questo attacco è fallito e Colpo Preciso non sia già stato usato'
const strike = 'Colpo Preciso: spendi 1 Speranza e conferma il successo'

async function seed(page: Page, fullStress = false) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((full) => {
    const key = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const pc = {
      ...base, id: 'p', name: 'Semidio inventato', classId: 'assassin', subclass: 'Gilda dei Carnefici', subclassStage: 'mastery', coreRules: 'manual', level: 8, proficiency: 3,
      hope: 3, hpMarked: 1, hpMax: 6, stressMarked: full ? 6 : 1, stressMax: 6, traits: { ...base.traits, agility: 3 }, hf: { transformation: 'demigod' },
      notes: 'GM_ONLY Fardello inventato', primaryWeapon: { id: 'w', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: 'Melee', damage: 'd6+2', damageType: 'phy', burden: 1, feature: '' }, secondaryWeapon: null,
    }
    localStorage.setItem(`${key}pcs`, JSON.stringify([pc, { ...pc, id: 'other', name: 'Altro Semidio inventato', stressMarked: 1 }]))
    localStorage.setItem(`${key}fear`, '4')
    localStorage.setItem(`${key}log`, '[]')
    localStorage.setItem(`${key}lastRoll`, 'null')
  }, fullStress)
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await dice.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p')
  await dice.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  return dice
}

const read = (page: Page) => page.evaluate(() => {
  const key = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${key}pcs`)!), fear: Number(localStorage.getItem(`${key}fear`)), log: JSON.parse(localStorage.getItem(`${key}log`)!), lastRoll: JSON.parse(localStorage.getItem(`${key}lastRoll`)!) }
})
type Saved = Awaited<ReturnType<typeof read>>
const rolls = (saved: Saved) => saved.log.filter((entry: { kind: string }) => entry.kind === 'roll')
const burden = (dice: Locator) => dice.locator('.callout').filter({ hasText: 'Fardello della Divinità' })
function unchangedRoll(after: Saved, before: Saved) {
  expect(after.lastRoll).toEqual({ ...before.lastRoll, label: after.lastRoll.label })
  expect(rolls(after)).toEqual(rolls(before))
}
async function register(dice: Locator, options: { difficulty?: string; hopeDie?: string; fearDie?: string } = {}) {
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await dice.getByLabel('Difficoltà', { exact: true }).fill(options.difficulty ?? '40')
  await dice.getByLabel('Dado Speranza', { exact: true }).fill(options.hopeDie ?? '2')
  await dice.getByLabel('Dado Paura', { exact: true }).fill(options.fearDie ?? '10')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
}
async function choose(dice: Locator, name: string) {
  await dice.getByLabel(consent, { exact: true }).check()
  await dice.getByRole('button', { name, exact: true }).click()
}

test('Stress una sola volta, alternativa assente e nuovo tiro riabilitato; callout desktop e privacy', async ({ page, context }, info) => {
  const dice = await seed(page); await register(dice)
  const before = await read(page)
  expect(before.pcs[0]).toMatchObject({ hope: 3, hpMarked: 1, stressMarked: 1 })
  expect(before.fear).toBe(5); expect(rolls(before)).toHaveLength(1)
  expect(before.lastRoll).toMatchObject({ total: 16, hope: 2, fear: 10, reaction: false })
  await expect(dice.getByRole('button', { name: stress, exact: true })).toBeDisabled()
  await expect(dice.getByRole('button', { name: fear, exact: true })).toBeDisabled()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await burden(dice).scrollIntoViewIfNeeded()
    await burden(dice).screenshot({ path: info.outputPath(`fardello-${width}.png`) })
    const bounds = await burden(dice).boundingBox()
    expect(bounds).not.toBeNull(); expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await choose(dice, stress)
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hope: 3, hpMarked: 1, stressMarked: 2 })
  expect(after.pcs[1]).toEqual(before.pcs[1]); expect(after.fear).toBe(5)
  unchangedRoll(after, before)
  await expect(dice.getByText('Conseguenza già risolta per questo tiro.', { exact: false })).toBeVisible()
  await expect(dice.getByRole('button', { name: stress, exact: true })).toHaveCount(0)
  await expect(dice.getByRole('button', { name: fear, exact: true })).toHaveCount(0)
  await expect(dice.locator('.die.hope')).toHaveText('2'); await expect(dice.locator('.die.fear')).toHaveText('10')
  await register(dice)
  await expect(dice.getByRole('button', { name: stress, exact: true })).toBeDisabled()
  await choose(dice, stress)
  const second = await read(page)
  expect(second.pcs[0]).toMatchObject({ hope: 3, hpMarked: 1, stressMarked: 3 })
  expect(second.fear).toBe(6); expect(rolls(second)).toHaveLength(2)
  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('GM_ONLY')
  await expect(players.locator('body')).not.toContainText('Fardello della Divinità')
})

test('la reazione fallita consente Paura senza premi ordinari o nuovo tiro', async ({ page }) => {
  const dice = await seed(page)
  await dice.getByLabel('Tiro di reazione', { exact: true }).check()
  await register(dice)
  const before = await read(page)
  expect(before.fear).toBe(4); expect(before.pcs[0]).toMatchObject({ hope: 3, hpMarked: 1, stressMarked: 1 })
  expect(before.lastRoll).toMatchObject({ hope: 2, fear: 10, total: 16, reaction: true })
  await choose(dice, fear)
  const after = await read(page)
  expect(after.fear).toBe(5); expect(after.pcs[0]).toMatchObject({ hope: 3, hpMarked: 1, stressMarked: 1 })
  unchangedRoll(after, before); expect(rolls(after)).toHaveLength(1)
  await expect(dice.getByRole('button', { name: stress, exact: true })).toHaveCount(0)
  await expect(dice.getByRole('button', { name: fear, exact: true })).toHaveCount(0)
})

test('Stress pieno resta una scelta e segna un PF senza Paura automatica aggiuntiva', async ({ page }) => {
  const dice = await seed(page, true); await register(dice)
  const before = await read(page)
  await expect(dice.getByText('Stress pieno: scegliere Stress segna 1 PF.', { exact: true })).toBeVisible()
  expect(before.fear).toBe(5)
  await choose(dice, stress)
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hope: 3, hpMarked: 2, stressMarked: 6 })
  expect(after.fear).toBe(5); unchangedRoll(after, before)
  expect(after.log.filter((entry: { text: string }) => entry.text.includes('Stress pieno: segna 1 PF'))).toHaveLength(1)
})

test('anteprima, successo naturale e critico non offrono il Fardello', async ({ page }) => {
  const dice = await seed(page)
  await dice.getByLabel('Applica Speranza/Paura', { exact: true }).uncheck()
  await register(dice)
  await expect(burden(dice)).toHaveCount(0)
  const preview = await read(page)
  expect(preview.fear).toBe(4); expect(preview.pcs[0]).toMatchObject({ hope: 3, hpMarked: 1, stressMarked: 1 })
  await dice.getByLabel('Applica Speranza/Paura', { exact: true }).check()
  await register(dice, { difficulty: '5' })
  await expect(dice.getByText('Successo con Paura', { exact: true })).toBeVisible()
  await expect(burden(dice)).toHaveCount(0)
  const success = await read(page)
  expect(success.fear).toBe(5); expect(success.pcs[0]).toMatchObject({ hope: 3, hpMarked: 1, stressMarked: 1 })
  await register(dice, { hopeDie: '8', fearDie: '8' })
  await expect(dice.getByText('Successo critico', { exact: true })).toBeVisible()
  await expect(burden(dice)).toHaveCount(0)
  const critical = await read(page)
  expect(critical.fear).toBe(5); expect(critical.pcs[0]).toMatchObject({ hope: 4, hpMarked: 1, stressMarked: 0 })
  expect(rolls(critical)).toHaveLength(3)
  expect(critical.pcs[0].effects?.some((effect: { id: string }) => effect.id.startsWith('hf:demigod-burden:')) ?? false).toBe(false)
})

test('senza Difficoltà solo la conferma del fallimento applica una conseguenza', async ({ page }) => {
  const dice = await seed(page); await register(dice, { difficulty: '' })
  const before = await read(page)
  expect(before.lastRoll.label).toBe('con Paura')
  await expect(dice.getByRole('button', { name: fear, exact: true })).toBeDisabled()
  expect(await read(page)).toEqual(before)
  await choose(dice, fear)
  const after = await read(page)
  expect(after.lastRoll.label).toBe('Fallimento con Paura')
  expect(after.fear).toBe(6); expect(after.pcs[0]).toMatchObject({ hope: 3, hpMarked: 1, stressMarked: 1 })
  unchangedRoll(after, before); expect(rolls(after)).toHaveLength(1)
  await expect(dice.getByRole('button', { name: stress, exact: true })).toHaveCount(0)
})

test('Colpo Preciso scelto prima trasforma il fallimento ed elimina il Fardello', async ({ page }) => {
  const dice = await seed(page); await register(dice)
  const before = await read(page)
  await expect(burden(dice)).toBeVisible()
  await dice.getByLabel(strikeConsent, { exact: true }).check()
  await dice.getByRole('button', { name: strike, exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hope: 2, hpMarked: 1, stressMarked: 1 })
  expect(after.fear).toBe(5); unchangedRoll(after, before)
  expect(after.lastRoll.label).toBe('Successo con Paura')
  await expect(burden(dice)).toHaveCount(0)
  await expect(dice.getByRole('button', { name: /^Tira danni/ })).toBeEnabled()
  expect(after.pcs[0].effects.some((effect: { id: string }) => effect.id === 'hf:true-strike:spent')).toBe(true)
  expect(after.pcs[0].effects.some((effect: { id: string }) => effect.id.startsWith('hf:demigod-burden:'))).toBe(false)
})

test('il Fardello già risolto blocca Colpo Preciso senza spendere Speranza', async ({ page }) => {
  const dice = await seed(page); await register(dice)
  const before = await read(page)
  await choose(dice, stress)
  await dice.getByLabel(strikeConsent, { exact: true }).check()
  await expect(dice.getByRole('button', { name: strike, exact: true })).toBeDisabled()
  await expect(dice.getByText('Fardello già risolto: l’esito del fallimento è stato confermato come definitivo.', { exact: true })).toBeVisible()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hope: 3, hpMarked: 1, stressMarked: 2 })
  expect(after.fear).toBe(5); unchangedRoll(after, before)
  expect(after.pcs[0].effects.some((effect: { id: string }) => effect.id === 'hf:true-strike:spent')).toBe(false)
  await expect(dice.getByRole('button', { name: /^Tira danni/ })).toHaveCount(0)
})

test('cambiare Semidio non addebita il fallimento precedente al nuovo attore', async ({ page }) => {
  const dice = await seed(page); await register(dice)
  await dice.getByLabel(consent, { exact: true }).check()
  const before = await read(page)
  await dice.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('other')
  await expect(burden(dice)).toHaveCount(0)
  await expect(dice.getByRole('button', { name: stress, exact: true })).toHaveCount(0)
  await expect(dice.getByRole('button', { name: fear, exact: true })).toHaveCount(0)
  expect(await read(page)).toEqual(before)
  expect(before.pcs[1]).toMatchObject({ id: 'other', hope: 3, hpMarked: 1, stressMarked: 1 })
  await dice.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p')
  await expect(burden(dice)).toHaveCount(0)
  expect(await read(page)).toEqual(before)
})

test('un PG modificato solo nel salvataggio blocca il Fardello senza sovrascrivere o segnare l’uso', async ({ page }) => {
  const dice = await seed(page); await register(dice)
  await dice.getByLabel(consent, { exact: true }).check()
  const raw = await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[0].stressMarked = 4
    const saved = JSON.stringify(pcs)
    localStorage.setItem(key, saved)
    return saved
  })
  const before = await read(page)
  await dice.getByRole('button', { name: stress, exact: true }).click()
  await expect(dice.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(before)
  expect(await page.evaluate(() => localStorage.getItem('daggerheart-gm-helper:pcs'))).toBe(raw)
  expect(before.fear).toBe(5); expect(before.pcs[0]).toMatchObject({ hope: 3, hpMarked: 1, stressMarked: 4 })
  expect(before.pcs[0].effects?.some((effect: { id: string }) => effect.id.startsWith('hf:demigod-burden:')) ?? false).toBe(false)
  expect(rolls(before)).toHaveLength(1)
})
