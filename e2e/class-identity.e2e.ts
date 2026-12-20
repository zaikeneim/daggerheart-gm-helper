import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs'
    const base = JSON.parse(localStorage.getItem(key)!)[0]
    const weapon = { id: 'arma', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1, feature: '' }
    localStorage.setItem(key, JSON.stringify([
      { ...base, id: 'm', name: 'Mago inventato', classId: 'wizard', stressMarked: 3 },
      { ...base, id: 'r', name: 'Fuorilegge inventato', classId: 'rogue', subclass: 'Ombra Notturna', level: 5, primaryWeapon: weapon },
      { ...base, id: 's', name: 'Stregone inventato', classId: 'sorcerer', domainCards: [{ id: 'c', card: { id: 'c1', name: 'Carta inventata', domain: 'Arcana', source: 'custom', level: 3, recallCost: 1, type: 'Spell', text: 'Effetto inventato per il test.' }, inLoadout: true, exhausted: true, tokens: 2 }] },
    ]))
  })
  await page.goto('/#/sessione')
  await page.reload()
}

test('Segni Misteriosi: scelta esplicita, premio singolo e nessun evento di tiro duplicato', async ({ page }, testInfo) => {
  await seed(page)
  await page.getByText('Segni Misteriosi · da scegliere', { exact: true }).click()
  await page.getByLabel('Numero dei Segni Misteriosi', { exact: true }).selectOption('4')
  await page.getByRole('button', { name: 'Imposta il segno', exact: true }).click()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Dadi tirati al tavolo').check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('4')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await dice.getByRole('button', { name: 'Segni: libera 1 Stress', exact: true }).scrollIntoViewIfNeeded(); await page.screenshot({ path: testInfo.outputPath(`segni-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await dice.getByRole('button', { name: 'Segni: libera 1 Stress', exact: true }).click()
  await expect(dice.getByRole('button', { name: 'Segni: +1 Speranza', exact: true })).toHaveCount(0)
  const result = await page.evaluate(() => ({ pc: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0], rolls: JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!).filter((l: { data?: { roll?: unknown } }) => l.data?.roll).length }))
  expect(result.pc.stressMarked).toBe(2)
  expect(result.pc.classState.mysterySign).toBe(4)
  expect(result.rolls).toBe(1)
})

test('Ammantato: il tiro termina la causa, il danno conserva Attacco Furtivo', async ({ page }) => {
  await seed(page)
  await page.getByRole('button', { name: 'Diventa Ammantato (conferma GM)', exact: true }).click()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('r')
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await dice.getByLabel('Difficoltà', { exact: true }).fill('5')
  await dice.getByLabel('Dadi tirati al tavolo').check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(dice.getByRole('button', { name: 'Tira danni 1d8+3d6', exact: true })).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[1].classState.cloaked)).toBe(false)
})

test('Potere Grezzo: solo un danno valido spende la carta; bonus fisso anche con critico', async ({ page }) => {
  await seed(page)
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByRole('button', { name: 'Danni', exact: true }).click()
  await dice.getByLabel('Incantesimo con Potere Grezzo', { exact: true }).check()
  await dice.getByLabel('Stregone del danno').selectOption('s')
  await dice.getByLabel('Carta per il Potere Grezzo').selectOption('c')
  await dice.getByLabel('Espressione danni', { exact: true }).fill('non-valido')
  await dice.getByRole('button', { name: 'Tira danni', exact: true }).click()
  await expect(dice.getByRole('alert')).toContainText('Espressione non valida')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[2].domainCards[0].inLoadout)).toBe(true)
  await dice.getByLabel('Espressione danni', { exact: true }).fill('1d4')
  await dice.getByLabel('Critico (massimo + tiro)', { exact: true }).check()
  await dice.getByRole('button', { name: 'Tira danni', exact: true }).click()
  const pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[2])
  expect(pc.domainCards[0]).toMatchObject({ inLoadout: false, exhausted: true, tokens: 2 })
  expect(pc.resources.find((r: { id: string }) => r.id === 'core:raw-power').current).toBe(0)
  await expect(dice.getByRole('status')).toContainText('+6')
})
