import { expect, test, type Locator, type Page } from '@playwright/test'

type AttackSource = 'primary' | 'secondary' | 'brawler' | 'ranged' | 'spell' | 'form' | 'companion'
interface SeedOptions {
  source?: AttackSource
  magic?: boolean
  secondaryClass?: boolean
  stage?: 'foundation' | 'mastery' | null
  level?: number
  hope?: number
  stress?: number
  scars?: number
  extraDamage?: boolean
  wolf?: boolean
}

async function seed(page: Page, options: SeedOptions = {}) {
  const openDice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  if (await openDice.count()) await openDice.getByLabel('Chiudi', { exact: true }).click()
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ source = 'primary', magic = false, secondaryClass = false, stage = 'mastery', level = 8, hope = 2, stress = 3, scars = 0, extraDamage = false, wolf = false }) => {
    const key = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const weapon = { id: 'primary-invented', name: 'Arma primaria inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: source === 'ranged' ? 'Far' : 'Melee', damage: extraDamage ? 'd8+1d6+2' : 'd8+2', damageType: magic ? 'mag' : 'phy', burden: 1, feature: '' }
    const secondary = { ...weapon, id: 'secondary-invented', name: 'Arma secondaria inventata', category: 'secondary', range: 'Melee', damage: 'd8+2' }
    const unarmed = source === 'brawler' || source === 'form'
    const pc = {
      ...base, id: 'p', name: 'Juggernaut inventato', classId: secondaryClass ? 'wizard' : 'brawler', subclass: secondaryClass ? '' : 'Juggernaut', subclassStage: stage ?? undefined,
      level, proficiency: 3, coreRules: 'manual', hope, scars, hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: stress, dead: false, unconscious: false,
      traits: { ...base.traits, agility: 3, knowledge: 2 }, spellcastTrait: 'knowledge', hf: wolf ? { transformation: 'werewolf', wolfForm: true } : {}, classState: {}, effects: [], resources: [], domainCards: [], advancements: [],
      primaryWeapon: unarmed ? null : weapon, secondaryWeapon: unarmed ? null : secondary, beastform: null, companion: null, multiclass: undefined,
      ...(secondaryClass ? { multiclass: { classId: 'brawler', subclass: 'Juggernaut', spellcastTrait: '' } } : {}),
      ...(source === 'form' ? { beastform: { name: 'Forma inventata', formIds: ['invented-form'], tier: 1, kind: 'standard', traitBonuses: { agility: 1 }, evasion: 1, attack: { range: 'Melee', trait: 'agility', damage: 'd8', damageType: 'phy' }, damageBonus: 0, thresholds: 0, advantages: [], features: [], fragile: false, since: 1 } } : {}),
      ...(source === 'companion' ? { multiclass: { classId: 'ranger', subclass: 'Ferale', spellcastTrait: 'agility' }, companion: { name: 'Compagno inventato', species: 'Creatura inventata', experiences: [{ name: '', bonus: 2 }, { name: '', bonus: 2 }], attack: 'Attacco inventato', damageType: 'phy', stressMarked: 0, upgrades: [], viciousDie: 0, away: false } } : {}),
    }
    const other = { ...base, id: 'other', name: 'Alleato inventato', classId: 'wizard', subclass: '', hope: 1, stressMarked: 2, effects: [], resources: [], hf: {}, classState: {}, beastform: null, companion: null, multiclass: undefined }
    localStorage.setItem(`${key}pcs`, JSON.stringify([pc, other]))
    const campaign = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Prova originale', status: 'active', pcIds: ['p', 'other'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${key}campaign`, JSON.stringify(campaign))
    localStorage.setItem(`${key}combat`, 'null')
    localStorage.setItem(`${key}fear`, '4')
    localStorage.setItem(`${key}log`, '[]')
    localStorage.setItem(`${key}lastRoll`, 'null')
  }, options)
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await dice.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p')
  await dice.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  return dice
}

const read = (page: Page) => page.evaluate(() => {
  const key = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${key}pcs`)!), combat: JSON.parse(localStorage.getItem(`${key}combat`)!), fear: Number(localStorage.getItem(`${key}fear`)), log: JSON.parse(localStorage.getItem(`${key}log`)!), lastRoll: JSON.parse(localStorage.getItem(`${key}lastRoll`)!) }
})
type Saved = Awaited<ReturnType<typeof read>>
const report = (dice: Locator) => dice.getByText(/Ebrezza della Lotta/)
const damageButton = (dice: Locator) => dice.getByRole('button', { name: /^Tira danni/ })
const dualityRolls = (saved: Saved) => saved.log.filter((entry: { kind: string; data?: { roll?: unknown } }) => entry.kind === 'roll' && entry.data?.roll)

async function register(dice: Locator, source: AttackSource = 'primary', critical = true) {
  const slot = source === 'ranged' ? 'primary' : source === 'spell' ? '' : source === 'form' ? 'beastform' : source
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption(slot)
  if (source === 'spell') {
    await dice.getByRole('checkbox', { name: /^Tiro da incantatore/ }).check()
    await dice.getByLabel('Danni dell’incantesimo', { exact: true }).fill('3d8+2')
  }
  const extra = dice.getByLabel('Somma dei dadi extra', { exact: true })
  if (await extra.count()) await extra.fill('4')
  await dice.getByLabel('Difficoltà', { exact: true }).fill('5')
  await dice.getByLabel('Dado Speranza', { exact: true }).fill(critical ? '6' : '10')
  await dice.getByLabel('Dado Paura', { exact: true }).fill(critical ? '6' : '2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
}

function unchangedOthers(after: Saved, before: Saved) {
  expect(after.pcs[1]).toEqual(before.pcs[1])
  expect(after.fear).toBe(before.fear)
  expect(after.combat).toEqual(before.combat)
  expect(after.pcs[0]).toMatchObject({ proficiency: 3, hpMarked: before.pcs[0].hpMarked, resources: before.pcs[0].resources })
}

test('Maestria Juggernaut: critico di arma in Mischia somma i premi e aumenta solo i dadi di questo danno', async ({ page }, info) => {
  const dice = await seed(page), before = await read(page)
  await register(dice)
  const rolled = await read(page)
  expect(rolled.pcs[0]).toMatchObject({ hope: 4, stressMarked: 1, proficiency: 3 })
  unchangedOthers(rolled, before)
  expect(dualityRolls(rolled)).toHaveLength(1)
  expect(rolled.lastRoll).toMatchObject({ hope: 6, fear: 6, kind: 'crit', label: 'Successo critico' })
  await expect(report(dice).first()).toBeVisible()
  await expect(report(dice).first()).toContainText('Speranza')
  await expect(report(dice).first()).toContainText('Stress')
  await expect(report(dice).first()).toContainText('Competenza')
  await expect(damageButton(dice)).toHaveText('Tira danni 4d8+2 (critico: massimo + tiro)')
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dice.screenshot({ path: info.outputPath(`ebbrezza-della-lotta-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await damageButton(dice).click()
  const damage = dice.locator('.dice-result').last()
  await expect(damage).toContainText('32 (crit)')
  const total = Number(await damage.locator('.total').innerText())
  expect(total).toBeGreaterThanOrEqual(38); expect(total).toBeLessThanOrEqual(66)
  const afterDamage = await read(page)
  expect(afterDamage.pcs).toEqual(rolled.pcs)
  expect(afterDamage.lastRoll).toEqual(rolled.lastRoll)
  expect(dualityRolls(afterDamage)).toEqual(dualityRolls(rolled))
})

test('Colpo del Lottatore usa P+1 per entrambi i gruppi di dadi senza modificare la Competenza della scheda', async ({ page }) => {
  const dice = await seed(page, { source: 'brawler' })
  await register(dice, 'brawler')
  const rolled = await read(page)
  expect(rolled.pcs[0]).toMatchObject({ hope: 4, stressMarked: 1, proficiency: 3, primaryWeapon: null, secondaryWeapon: null })
  await expect(damageButton(dice)).toHaveText('Tira danni 4d8+4d6 (critico: massimo + tiro)')
  await damageButton(dice).click()
  await expect(dice.locator('.dice-result').last()).toContainText('56 (crit)')
  const afterDamage = await read(page)
  expect(afterDamage.pcs).toEqual(rolled.pcs)
  expect(afterDamage.lastRoll).toEqual(rolled.lastRoll)
})

test('anche un’arma magica in Mischia e l’arma secondaria concedono Ebrezza', async ({ page }) => {
  for (const options of [{ source: 'primary' as const, magic: true }, { source: 'secondary' as const, magic: false }]) {
    const dice = await seed(page, options), before = await read(page)
    await register(dice, options.source)
    const after = await read(page)
    expect(after.pcs[0]).toMatchObject({ hope: 4, stressMarked: 1, proficiency: 3 })
    unchangedOthers(after, before)
    await expect(report(dice).first()).toBeVisible()
    await expect(damageButton(dice)).toHaveText('Tira danni 4d8+2 (critico: massimo + tiro)')
  }
})

test('arma a distanza, incantesimo, Forma Bestiale e compagno conservano soltanto i premi critici ordinari', async ({ page }) => {
  for (const source of ['ranged', 'spell', 'form', 'companion'] as const) {
    const dice = await seed(page, { source }), before = await read(page)
    await register(dice, source)
    const after = await read(page)
    expect(after.pcs[0]).toMatchObject({ hope: 3, stressMarked: 2, proficiency: 3 })
    unchangedOthers(after, before)
    await expect(report(dice)).toHaveCount(0)
    if (source === 'ranged' || source === 'spell') await expect(damageButton(dice)).toHaveText('Tira danni 3d8+2 (critico: massimo + tiro)')
    if (source === 'companion') await expect(damageButton(dice)).toHaveText('Tira danni 3d6 (critico: massimo + tiro)')
  }
})

test('Juggernaut multiclasse e stadio Base anche al livello 10 non acquisiscono la Maestria', async ({ page }) => {
  for (const options of [{ secondaryClass: true, stage: 'mastery' as const }, { level: 10, stage: 'foundation' as const }, { level: 10, stage: null }]) {
    const dice = await seed(page, options), before = await read(page)
    await register(dice)
    const after = await read(page)
    expect(after.pcs[0]).toMatchObject({ hope: 3, stressMarked: 2, proficiency: 3 })
    unchangedOthers(after, before)
    await expect(report(dice)).toHaveCount(0)
    await expect(damageButton(dice)).toHaveText('Tira danni 3d8+2 (critico: massimo + tiro)')
  }
})

test('il critico di reazione concede il solo premio di Ebrezza e P+1 per il danno', async ({ page }) => {
  const dice = await seed(page), before = await read(page)
  await dice.getByLabel('Tiro di reazione', { exact: true }).check()
  await register(dice)
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hope: 3, stressMarked: 2, proficiency: 3 })
  expect(after.lastRoll).toMatchObject({ reaction: true, hope: 6, fear: 6, kind: 'crit' })
  unchangedOthers(after, before)
  await expect(report(dice).first()).toBeVisible()
  await expect(damageButton(dice)).toHaveText('Tira danni 4d8+2 (critico: massimo + tiro)')
  await damageButton(dice).click()
  expect((await read(page)).pcs).toEqual(after.pcs)
})

test('l’anteprima senza risorse non applica premi aggiuntivi né Competenza temporanea', async ({ page }) => {
  const dice = await seed(page), before = await read(page)
  await dice.getByLabel('Applica Speranza/Paura', { exact: true }).uncheck()
  await register(dice)
  const after = await read(page)
  expect(after.pcs).toEqual(before.pcs); expect(after.fear).toBe(before.fear)
  await expect(report(dice)).toHaveCount(0)
  await expect(damageButton(dice)).toHaveText('Tira danni 3d8+2 (critico: massimo + tiro)')
  await damageButton(dice).click()
  expect((await read(page)).pcs).toEqual(before.pcs)
})

test('il premio rispetta il massimo di Speranza con Cicatrici e lo Stress non scende sotto zero', async ({ page }) => {
  for (const options of [{ hope: 3, stress: 0, scars: 2, expectedHope: 4 }, { hope: 6, stress: 1, scars: 0, expectedHope: 6 }]) {
    const dice = await seed(page, options), before = await read(page)
    await register(dice)
    const after = await read(page)
    expect(after.pcs[0]).toMatchObject({ hope: options.expectedHope, stressMarked: 0, scars: options.scars, proficiency: 3 })
    unchangedOthers(after, before)
    await expect(report(dice).first()).toBeVisible()
    await expect(damageButton(dice)).toHaveText('Tira danni 4d8+2 (critico: massimo + tiro)')
  }
})

test('rettificare i controlli e rilanciare danni conserva lo snapshot, senza duplicare premi o aumentare dadi extra', async ({ page }) => {
  const dice = await seed(page, { extraDamage: true })
  await register(dice)
  const rolled = await read(page)
  await expect(damageButton(dice)).toHaveText('Tira danni 4d8+1d6+2 (critico: massimo + tiro)')
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('secondary')
  await dice.getByLabel('Difficoltà', { exact: true }).fill('40')
  await expect(damageButton(dice)).toHaveText('Tira danni 4d8+1d6+2 (critico: massimo + tiro)')
  await damageButton(dice).click()
  await expect(dice.locator('.dice-result').last()).toContainText('38 (crit)')
  const first = await read(page)
  expect(first.pcs).toEqual(rolled.pcs); expect(first.lastRoll).toEqual(rolled.lastRoll)
  await expect(damageButton(dice)).toBeEnabled()
  await damageButton(dice).click()
  await expect(damageButton(dice)).toHaveText('Tira danni 4d8+1d6+2 (critico: massimo + tiro)')
  const rerolled = await read(page)
  expect(rerolled.pcs).toEqual(rolled.pcs)
  expect(rerolled.lastRoll).toEqual(rolled.lastRoll)
  expect(dualityRolls(rerolled)).toEqual(dualityRolls(rolled))
  await register(dice, 'primary', false)
  const next = await read(page)
  expect(next.pcs[0]).toMatchObject({ hope: 5, stressMarked: 1, proficiency: 3 })
  await expect(report(dice)).toHaveCount(0)
  await expect(damageButton(dice)).toHaveText('Tira danni 3d8+1d6+2')
  expect(dualityRolls(next)).toHaveLength(2)
})

test('Forma di Lupo compensa il costo ordinario del critico e conserva il d10 senza scalarlo con la Competenza', async ({ page }) => {
  const dice = await seed(page, { wolf: true }), before = await read(page)
  await register(dice)
  const rolled = await read(page)
  expect(rolled.pcs[0]).toMatchObject({ hope: 4, stressMarked: 2, hpMarked: 1, proficiency: 3, hf: { transformation: 'werewolf', wolfForm: true } })
  unchangedOthers(rolled, before)
  expect(dualityRolls(rolled)).toHaveLength(1)
  await expect(report(dice).first()).toBeVisible()
  await expect(damageButton(dice)).toHaveText('Tira danni 4d8+2+1d10 (critico: massimo + tiro)')
  await damageButton(dice).click()
  await expect(dice.locator('.dice-result').last()).toContainText('42 (crit)')
  const afterDamage = await read(page)
  expect(afterDamage.pcs).toEqual(rolled.pcs)
  expect(afterDamage.lastRoll).toEqual(rolled.lastRoll)
  expect(dualityRolls(afterDamage)).toEqual(dualityRolls(rolled))
})
