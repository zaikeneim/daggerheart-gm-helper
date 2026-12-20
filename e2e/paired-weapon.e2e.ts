import { expect, test, type Page } from '@playwright/test'

const paired = "Accoppiato: +3 al danno dell'arma primaria contro bersagli entro distanza di Mischia."

/** Due PG inventati: la secondaria di Ada ha la proprietà Accoppiato, Berto solo la primaria. */
async function seed(page: Page) {
  await page.clock.install()
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((feature) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(k + 'pcs')!)[0]
    const weapon = { id: 'primary', name: 'Spada inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, feature: '' }
    const a = { ...base, id: 'a', name: 'Ada inventata', classId: 'guardian', coreRules: 'manual', level: 8, proficiency: 3, hope: 5, scars: 0, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0,
      traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, effects: [], resources: [], domainCards: [], advancements: [], multiclass: undefined, beastform: null, companion: null, classState: {}, hf: {},
      primaryWeapon: weapon, secondaryWeapon: { ...weapon, id: 'secondary', name: 'Pugnale inventato', category: 'secondary', damage: 'd6', feature }, inventoryWeapons: [] }
    const b = { ...a, id: 'b', name: 'Berto inventato', primaryWeapon: { ...weapon, id: 'b-primary' }, secondaryWeapon: null }
    localStorage.setItem(k + 'pcs', JSON.stringify([a, b]))
    const campaign = JSON.parse(localStorage.getItem(k + 'campaign')!)
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Prova inventata', status: 'active', pcIds: ['a', 'b'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(k + 'campaign', JSON.stringify(campaign))
    for (const [key, value] of Object.entries({ combat: null, fear: 3, log: [], lastRoll: null })) localStorage.setItem(k + key, JSON.stringify(value))
  }, paired)
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
}
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))

const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const errors: string[] = []
  pageErrors.set(page, errors)
  page.on('pageerror', (e) => errors.push(e.message))
})
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

test('tiro singolo: Accoppiato compare solo con la secondaria riconosciuta e somma il bonus una volta', async ({ page }) => {
  await seed(page)
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('b')
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await expect(dice.getByText(/Accoppiato della secondaria/)).toHaveCount(0)
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('a')
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  const box = dice.getByRole('checkbox', { name: 'Confermo il bersaglio in Mischia · Accoppiato della secondaria, +3 al danno primario', exact: true })
  await box.check()
  await expect(dice.getByText('Il bonus fisso appartiene solo alla primaria', { exact: false })).toBeVisible()
  // statistiche dell'arma e della scheda invariate: il bonus vive solo nel tiro
  expect((await read(page))[0].primaryWeapon.damage).toBe('d8+2')
})

test('Combinato: il danno del vero attacco primario include Accoppiato una sola volta', async ({ page }) => {
  await seed(page)
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('tag')
  await d.getByLabel('Difficoltà del tiro', { exact: true }).fill('5')
  await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  for (const i of [1, 2]) {
    await d.getByLabel(`Speranza ${i}`, { exact: true }).fill(i === 1 ? '10' : '6')
    await d.getByLabel(`Paura ${i}`, { exact: true }).fill('2')
  }
  // il partner non ha una secondaria con la proprietà: nessuna casella per lui
  await expect(d.getByText(/Berto inventato: attacco con .* Accoppiato/)).toHaveCount(0)
  await d.getByRole('checkbox', { name: /^Ada inventata: attacco con Spada inventata contro un bersaglio entro Mischia · Accoppiato \+3/ }).check()
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
  const before = await read(page)
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
  expect(await read(page)).toEqual(before)
  await d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
  const danno = d.getByLabel('Danni partecipante 1', { exact: true })
  await expect(danno).toHaveValue('3d8+5')
  await expect(danno).toHaveAttribute('readonly', '')
  await expect(d.getByText('Accoppiato · Ada inventata: bonus della secondaria già incluso una volta nella base 3d8+5.', { exact: true })).toBeVisible()
  const saved = await read(page)
  expect(saved[0].primaryWeapon.damage).toBe('d8+2')
  expect(saved[0].proficiency).toBe(3)
})
