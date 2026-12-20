import { expect, test, type Page } from '@playwright/test'
async function attackWithAllyAura(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', base = JSON.parse(localStorage.getItem(key)!)[0]
    const attacker = { ...base, id: 'fighter', name: 'Alleato inventato', classId: 'warrior', subclass: 'Chiamata del Coraggio', subclassStage: 'foundation', hope: 2, notes: 'GM_ONLY attaccante', primaryWeapon: { id: 'w', name: 'Arma originale', source: 'custom', category: 'primary', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd6+2', damageType: 'phy', burden: 1, feature: '' } }
    const druid = { ...base, id: 'druid', name: 'Druido inventato', classId: 'druid', subclass: 'Custode degli Elementi', subclassStage: 'specialization', hope: 3, notes: 'GM_ONLY fonte', classState: { channel: { element: 'fire', aura: true } } }
    localStorage.setItem(key, JSON.stringify([attacker, druid]))
    const template = { id: 't', name: 'Avversario originale', source: 'custom', tier: 1, type: 'Standard', difficulty: 5, major: 5, severe: 10, hp: 8, stress: 3, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: '', experiences: [], features: [] }
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'c', name: 'Scontro originale', startedAt: 0, gmActivations: 0, environment: null, adversaries: [{ id: 'a', label: 'Avversario originale', template, hpMarked: 2, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: 'GM_ONLY nemico' }] }))
  })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('fighter')
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await dice.getByLabel('Difficoltà', { exact: true }).fill('5')
  await dice.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10'); await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: /^Registra il tiro/ }).click(); await dice.getByRole('button', { name: /^Tira danni/ }).click()
  await dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true })
  await d.getByRole('combobox', { name: 'Capacità da risolvere', exact: true }).selectOption('fire-aura')
  await d.getByRole('combobox', { name: 'Bersaglio originario dell’attacco', exact: true }).selectOption('a')
  await d.getByLabel('Il bersaglio Ravvicinato ha appena segnato almeno un PF', { exact: true }).check()
  await d.getByLabel('Confermo momento, portate e conseguenze non ancora applicate', { exact: true }).check()
  return d
}
const read = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), enemy: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!).adversaries[0], rolls: JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!).filter((l: { kind: string }) => l.kind === 'roll').length }))
test('danno di un alleato: scelta della fonte, solo Stress, nessun altro tiro né costo', async ({ page, context }, info) => {
  const d = await attackWithAllyAura(page), before = await read(page)
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('fonti diverse')
  expect((await read(page)).enemy.stressMarked).toBe(0)
  await d.getByRole('checkbox', { name: 'Aura di Fuoco di Druido inventato · bersaglio Ravvicinato', exact: true }).check()
  await expect(d.getByRole('alert')).toHaveCount(0)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`aura-alleato-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click(); await expect(d).toHaveCount(0)
  const after = await read(page)
  expect(after.enemy).toMatchObject({ hpMarked: 2, stressMarked: 1 })
  expect(after.pcs).toEqual(before.pcs); expect(after.rolls).toBe(before.rolls)
  await expect(page.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})
test('aura terminata nel salvataggio di un’altra finestra: dialogo obsoleto senza conseguenze', async ({ page, context }) => {
  const d = await attackWithAllyAura(page)
  await d.getByRole('checkbox', { name: 'Aura di Fuoco di Druido inventato · bersaglio Ravvicinato', exact: true }).check()
  const other = await context.newPage(); await other.goto('/#/sessione')
  await other.evaluate(() => { const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!); pcs[1].classState.channel = null; pcs[0].hope = 1; localStorage.setItem(key, JSON.stringify(pcs)) })
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('altra finestra')
  const after = await read(page); expect(after.enemy.stressMarked).toBe(0); expect(after.pcs[1].classState.channel).toBeNull(); expect(after.pcs[0].hope).toBe(1)
})
