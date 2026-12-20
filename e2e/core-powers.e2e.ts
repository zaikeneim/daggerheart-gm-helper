import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs'
    const pc = JSON.parse(localStorage.getItem(key)!)[0]
    const weapon = { id: 'w', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1, feature: '' }
    localStorage.setItem(key, JSON.stringify([
      { ...pc, id: 'd', name: 'Druido inventato', classId: 'druid', subclass: 'Custode degli Elementi', subclassStage: 'mastery', level: 8, proficiency: 3 },
      { ...pc, id: 'a', name: 'Alleato inventato', classId: 'ranger', subclass: 'Apripista', hpMarked: 3, stressMarked: 4 },
      { ...pc, id: 's', name: 'Stregone inventato', classId: 'sorcerer', subclass: 'Potere Elementale', subclassStage: 'mastery', level: 8, proficiency: 2, hope: 5, primaryWeapon: weapon },
      { ...pc, id: 'r', name: 'Fuorilegge inventato', classId: 'rogue', subclass: 'Ombra Notturna', subclassStage: 'mastery', level: 8, primaryWeapon: weapon, conditions: ['restrained'] },
      { ...pc, id: 'h', name: 'Consacrato inventato', classId: 'seraph', subclass: 'Emissario Divino', subclassStage: 'specialization', level: 5 },
    ]))
  })
  await page.goto('/#/sessione')
  await page.reload()
}
const pcCard = (page: Page, name: string) => page.locator('.card').filter({ has: page.getByRole('heading', { name, exact: true }) })
async function power(page: Page, name: string, id: string) {
  await pcCard(page, name).getByRole('button', { name: 'Privilegi e capacità…', exact: true }).click()
  const modal = page.getByRole('dialog', { name: `Privilegi · ${name}`, exact: true })
  await modal.getByLabel('Privilegio da usare', { exact: true }).selectOption(id)
  return modal
}
async function apply(modal: ReturnType<Page['getByRole']>) {
  await modal.getByLabel('Confermo momento, portata e presupposti narrativi del privilegio', { exact: true }).check()
  await modal.getByRole('button', { name: 'Applica privilegio e costi', exact: true }).click()
}

test('Incanalamento e aura: fonte condivisa persistente, un danno Grave termina entrambi', async ({ page }) => {
  await seed(page)
  await apply(await power(page, 'Druido inventato', 'channel-earth'))
  const aura = await power(page, 'Druido inventato', 'element-aura')
  await aura.getByRole('checkbox', { name: 'Alleato inventato', exact: true }).check()
  await apply(aura)
  await page.reload()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[1].effects[0].modifiers.traits.strength)).toBe(1)
  await pcCard(page, 'Druido inventato').getByRole('button', { name: 'Subisce danni', exact: true }).click()
  const damage = page.getByRole('dialog', { name: 'Danni a Druido inventato', exact: true })
  await damage.getByLabel('Danno', { exact: true }).fill('999')
  await damage.getByLabel(/Segna una Casella Armatura/).uncheck()
  await damage.getByRole('button', { name: 'Applica', exact: true }).click()
  const pcs = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))
  expect(pcs[0].classState.channel).toBeNull()
  expect(pcs[0].stressMarked).toBe(1)
  expect(pcs[1].effects).toEqual([])
})

test('Trascendenza: due scelte reali, bonus visibile senza modificare Competenza base', async ({ page }, testInfo) => {
  await seed(page)
  const modal = await power(page, 'Stregone inventato', 'transcend')
  await modal.getByLabel('Competenza +1', { exact: true }).check()
  await modal.getByLabel('Evasione +2', { exact: true }).check()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await modal.getByRole('button', { name: 'Applica privilegio e costi', exact: true }).scrollIntoViewIfNeeded(); await page.screenshot({ path: testInfo.outputPath(`privilegi-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await apply(modal)
  const pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[2])
  expect(pc.proficiency).toBe(2)
  expect(pc.effects[0].modifiers).toMatchObject({ proficiency: 1, evasion: 2 })
  await expect(pcCard(page, 'Stregone inventato')).toContainText('3d8')
  await page.reload()
  await expect(pcCard(page, 'Stregone inventato')).toContainText('3d8')
})

test('Svanire: rimuove Trattenuto, resta durante attacco e finisce con Paura', async ({ page }) => {
  await seed(page)
  await apply(await power(page, 'Fuorilegge inventato', 'vanish'))
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('r')
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await dice.getByLabel('Difficoltà', { exact: true }).fill('5')
  await dice.getByLabel('Dadi tirati al tavolo').check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  let pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[3])
  expect(pc.conditions).not.toContain('restrained')
  expect(pc.classState.cloaked).toBe(true)
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('1')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[3])
  expect(pc.classState.cloaked).toBe(false)
  expect(pc.classState.vanished).toBe(false)
})

test('Tocco Ristoratore: PF e Stress condividono due usi dopo la Specializzazione', async ({ page }) => {
  await seed(page)
  const hp = await power(page, 'Consacrato inventato', 'touch-hp')
  await hp.getByLabel('Alleato inventato', { exact: true }).check()
  await apply(hp)
  const stress = await power(page, 'Consacrato inventato', 'touch-stress')
  await stress.getByLabel('Alleato inventato', { exact: true }).check()
  await apply(stress)
  const third = await power(page, 'Consacrato inventato', 'touch-hp')
  await third.getByLabel('Confermo momento, portata e presupposti narrativi del privilegio', { exact: true }).check()
  await expect(third.getByRole('button', { name: 'Applica privilegio e costi', exact: true })).toBeDisabled()
  const pcs = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))
  expect(pcs[1]).toMatchObject({ hpMarked: 1, stressMarked: 2 })
  expect(pcs[4].resources.find((r: { id: string }) => r.id === 'core:power:touch').current).toBe(0)
})
