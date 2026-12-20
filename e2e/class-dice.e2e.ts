import { expect, type Page, test } from '@playwright/test'

async function seedClasses(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs'
    const base = JSON.parse(localStorage.getItem(key)!)[0]
    const pcs = [
      { ...base, id: 'b', name: 'Bardo inventato', classId: 'bard', subclass: 'Oratore', level: 5 },
      { ...base, id: 's', name: 'Consacrato inventato', classId: 'seraph', subclass: 'Emissario Divino', spellcastTrait: 'strength', traits: { ...base.traits, strength: 2 } },
      { ...base, id: 'a', name: 'Alleato inventato', classId: 'warrior' },
      { ...base, id: 'g', name: 'Guardiano inventato', classId: 'guardian', subclass: 'Valoroso', level: 5, stressMarked: base.stressMax, conditions: ['restrained'], primaryWeapon: { id: 'test', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1, feature: '' } },
    ]
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  await page.goto('/#/sessione')
  await page.reload()
}

test('A Raccolta e Preghiera: consumo per PG, bonus dopo il tiro senza duplicare eventi', async ({ page }, testInfo) => {
  await seedClasses(page)
  await page.getByRole('button', { name: 'Chiamata A Raccolta…' }).click()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.screenshot({ path: testInfo.outputPath(`rally-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await page.getByRole('button', { name: 'Assegna i dadi' }).click()
  await page.getByRole('button', { name: 'Prepara Dadi Preghiera', exact: true }).click()
  await page.getByLabel('Valori tirati al tavolo (vuoto = tira nell’app)').fill('4, 1')
  await page.getByRole('button', { name: 'Registra i Dadi Preghiera', exact: true }).click()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('a')
  await dice.getByLabel('Tratto', { exact: true }).selectOption('none')
  await dice.getByLabel('Difficoltà', { exact: true }).fill('20')
  await dice.getByLabel('Dadi tirati al tavolo').check()
  await dice.getByLabel('A Raccolta per questo tiro (prima di tirare)').selectOption({ label: 'Dado d8' })
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('5')
  await dice.getByLabel('Somma dei dadi extra').fill('4')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await dice.getByText('Dadi Preghiera disponibili', { exact: true }).click()
  await dice.getByLabel('Consacrato che offre Preghiera').selectOption('s')
  const prayer = dice.getByRole('checkbox', { name: /Dado 1:/ })
  await prayer.check()
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:lastRoll')!))
  const value = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!).find((p: { id: string }) => p.id === 's').classState.prayerDice[0].value)
  await dice.getByRole('button', { name: /Aggiungi Preghiera al tiro già effettuato/ }).click()
  const data = await page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), log: JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!), roll: JSON.parse(localStorage.getItem('daggerheart-gm-helper:lastRoll')!) }))
  expect(data.pcs.find((p: { id: string }) => p.id === 'a').classState.rallyDice).toHaveLength(0)
  expect(data.pcs.find((p: { id: string }) => p.id === 'b').classState.rallyDice).toHaveLength(1)
  expect(data.pcs.find((p: { id: string }) => p.id === 's').classState.prayerDice).toHaveLength(1)
  expect(data.roll.total).toBe(19 + value)
  expect(data.roll.ts).toBe(before.ts)
  expect(data.log.filter((e: { data?: { roll?: unknown } }) => e.data?.roll)).toHaveLength(1)
})

test('Inarrestabile: danno catturato prima dell’avanzamento, un solo avanzamento per tiro e fine scena', async ({ page }) => {
  await seedClasses(page)
  await page.getByRole('button', { name: 'Diventa Inarrestabile' }).click()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('g')
  await dice.getByLabel('Attacco con arma').selectOption('primary')
  await dice.getByLabel('Difficoltà', { exact: true }).fill('5')
  await dice.getByLabel('Dadi tirati al tavolo').check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('5')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await dice.getByRole('button', { name: 'Tira danni 1d8+1', exact: true }).click()
  const confirm = dice.getByRole('button', { name: 'Questo tiro danni ha inflitto PF (+1 Inarrestabile)', exact: true })
  await confirm.click()
  await expect(confirm).toBeDisabled()
  await expect(dice.getByRole('button', { name: 'Tira danni 1d8+1', exact: true })).toBeVisible()
  await dice.getByRole('button', { name: 'Chiudi', exact: true }).click()
  await page.getByRole('button', { name: 'Nuova scena', exact: true }).click()
  const pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!).find((p: { id: string }) => p.id === 'g'))
  expect(pc.classState.unstoppable).toBeNull()
  expect(pc.conditions).toEqual(['restrained'])
  await expect(page.getByRole('button', { name: 'Diventa Inarrestabile' })).toBeDisabled()
})
