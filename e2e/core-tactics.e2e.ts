import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, focused = false) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate((focused) => {
    const key = 'daggerheart-gm-helper:pcs'
    const base = JSON.parse(localStorage.getItem(key)!)[0]
    const primaryWeapon = { id: 'w', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1, feature: '' }
    localStorage.setItem(key, JSON.stringify([
      { ...base, id: 'r', name: 'Ranger inventato', classId: 'ranger', subclass: 'Apripista', hope: 4, primaryWeapon, classState: focused ? { rangerFocus: { targetId: 'a', label: 'Bersaglio inventato' } } : {} },
      { ...base, id: 's', name: 'Guerriero inventato', classId: 'warrior', subclass: 'Chiamata dello Sterminatore', subclassStage: 'specialization', proficiency: 3, hope: 4, primaryWeapon, classState: { slayerDice: 2 } },
    ]))
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'c', name: 'Scontro inventato', environment: null, startedAt: 0, adversaries: [{ id: 'a', label: 'Bersaglio inventato', template: { id: 't', name: 'Avversario inventato', source: 'custom', tier: 1, type: 'Standard', description: '', motives: '', difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 1, attackName: 'Attacco inventato', range: 'Melee', damage: '1d4', damageType: 'phy', experiences: [], features: [] }, hpMarked: 0, stressMarked: 0, defeated: false, acted: false, tokens: 0, conditions: [], notes: '' }] }))
    localStorage.setItem('daggerheart-gm-helper:fear', '3')
  }, focused)
  await page.goto('/#/sessione')
  await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await dice.getByText('Tattiche di classe · bersaglio e dadi', { exact: true }).click()
  await dice.getByLabel('Bersaglio dell’attacco', { exact: true }).selectOption('a')
  await dice.getByLabel('Dadi tirati al tavolo').check()
  return dice
}

test('Focus: costo prima del tiro, bersaglio persistente, Stress confermato una sola volta', async ({ page }, testInfo) => {
  const dice = await seed(page)
  await dice.getByLabel('1 Speranza prima del tiro:', { exact: false }).check()
  await dice.getByLabel('Difficoltà', { exact: true }).fill('5')
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: testInfo.outputPath(`tattiche-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  let pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  expect(pc.classState.rangerFocus.targetId).toBe('a')
  expect(pc.hope).toBe(4)
  await expect(dice.getByRole('button', { name: 'Tira danni 1d8', exact: true })).toBeVisible()
  await dice.getByRole('button', { name: 'Tira danni 1d8', exact: true }).click()
  const hit = dice.getByRole('button', { name: 'Conferma danno al bersaglio → Stress da Focus / Predatore', exact: true })
  await hit.click()
  await expect(hit).toBeDisabled()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!).adversaries[0].stressMarked)).toBe(1)
  await page.reload()
  pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  expect(pc.classState.rangerFocus.targetId).toBe('a')
})

test('Rilancio Focus: i due risultati producono una sola applicazione finale di Speranza e Paura', async ({ page }) => {
  const dice = await seed(page, true)
  await dice.getByLabel('Se fallisce, termina Focus').check()
  await dice.getByLabel('Dadi rilancio Focus', { exact: true }).fill('11 5')
  await dice.getByLabel('Difficoltà', { exact: true }).fill('15')
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('1')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  const data = await page.evaluate(() => ({ pc: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0], fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!), rolls: JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!).filter((l: { data?: { roll?: unknown } }) => l.data?.roll).length }))
  expect(data.pc.classState.rangerFocus).toBeNull()
  expect(data.pc.hope).toBe(5)
  expect(data.fear).toBe(3)
  expect(data.rolls).toBe(1)
})

test('Sterminatore: spesa al tiro, sostituzione Speranza e dadi danno non duplicano il costo', async ({ page }) => {
  const dice = await seed(page)
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('s')
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await dice.getByText('Tattiche di classe · bersaglio e dadi', { exact: true }).click()
  await dice.getByLabel('Con Speranza, conserva un d6').check()
  await dice.getByLabel('Dadi Sterminatore per attacco', { exact: true }).fill('2')
  await dice.getByLabel('Valori d6 Sterminatore', { exact: true }).fill('3 4')
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[1].classState.slayerDice)).toBe(1)
  await dice.getByLabel('Dadi Sterminatore per danni', { exact: true }).fill('1')
  await dice.getByRole('button', { name: /^Tira danni / }).click()
  await expect(dice.getByRole('button', { name: /^Tira danni .*\+1d6$/ })).toBeVisible()
  await dice.getByRole('button', { name: /^Tira danni / }).click()
  const pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[1])
  expect(pc.classState.slayerDice).toBe(0)
  expect(pc.hope).toBe(4)
})
