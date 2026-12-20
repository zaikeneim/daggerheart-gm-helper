import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, enabled = true, fear = 4) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ enabled, fear }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const card = { id: 'o', card: { id: 'import-invented', name: 'Colpo Crudele', domain: 'Dread', level: 5, type: 'Spell', recallCost: 2, source: 'import', text: 'GM_ONLY inventato' }, inLoadout: true, exhausted: false, tokens: 0, ...(enabled ? { mechanic: 'dread-cruel-strike' } : {}) }
    const weapon = { id: 'w', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd6+2', damageType: 'phy', burden: 1, feature: '' }
    localStorage.setItem(`${k}pcs`, JSON.stringify([{ ...base, id: 'p', name: 'Eroe inventato', level: 5, hope: 4, primaryWeapon: weapon, domainCards: [card], notes: 'GM_ONLY note' }, { ...base, id: 'out', name: 'Assente inventato', hope: 6 }]))
    const c = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    c.adventures = [{ adventureId: 'synthetic', title: 'Prova originale', status: 'active', pcIds: ['p'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${k}campaign`, JSON.stringify(c)); localStorage.setItem(`${k}fear`, JSON.stringify(fear))
    const template = { id: 't', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 5, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: 'GM_ONLY descrizione', motives: '', attackName: 'Attacco inventato', experiences: [], features: [] }
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Prova originale', startedAt: 0, environment: null, adversaries: ['a', 'b'].map((id) => ({ id, label: `Bersaglio ${id}`, template, hpMarked: id === 'a' ? 5 : 1, stressMarked: 0, defeated: id === 'a', acted: false, tokens: 0, conditions: [], notes: 'GM_ONLY mostro' })) }))
  }, { enabled, fear })
  await page.goto('/#/sessione'); await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await d.getByLabel('Difficoltà', { exact: true }).fill('5'); await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Dado Speranza', { exact: true }).fill('11'); await d.getByLabel('Dado Paura', { exact: true }).fill('2')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  return d
}
const read = (p: Page) => p.evaluate(() => { const k = 'daggerheart-gm-helper:'; return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), fear: JSON.parse(localStorage.getItem(`${k}fear`)!), combat: JSON.parse(localStorage.getItem(`${k}combat`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!) } })
async function open(page: Page) {
  await page.getByRole('button', { name: 'Colpo Crudele…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Colpo Crudele · conseguenza dopo i PF', exact: true })
}
async function confirm(d: ReturnType<Page['getByRole']>) {
  await d.getByLabel('Il bersaglio ha subito almeno un PF da questo mio attacco', { exact: true }).check()
  await d.getByLabel('Confermo momento e costo non ancora risolti per questo bersaglio', { exact: true }).check()
}
test('Colpo Crudele: danno prima, conferme distinte, colpo letale e bersagli multipli senza doppia applicazione', async ({ page, context }, info) => {
  const dice = await seed(page); await expect(page.getByRole('button', { name: 'Colpo Crudele…', exact: true })).toHaveCount(0)
  await dice.getByRole('button', { name: /^Tira danni/ }).click()
  const before = await read(page)
  let d = await open(page); await d.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await open(page); await d.getByRole('combobox', { name: 'Bersaglio di Colpo Crudele', exact: true }).selectOption('a')
  const pay = d.getByRole('button', { name: 'Spendi 1 Speranza e riduci la Paura di 1', exact: true })
  await expect(pay).toBeDisabled(); await d.getByLabel('Il bersaglio ha subito almeno un PF da questo mio attacco', { exact: true }).check(); await expect(pay).toBeDisabled()
  await confirm(d)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`colpo-crudele-${width}.png`) })
    const box = await d.boundingBox(); expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await pay.click(); await expect(d.getByRole('status')).toContainText('Spesa 1 Speranza; Paura del GM ridotta di 1')
  let after = await read(page); expect(after.pcs[0].hope).toBe(before.pcs[0].hope - 1); expect(after.fear).toBe(3)
  expect(after.combat).toEqual(before.combat); expect(after.pcs[1]).toEqual(before.pcs[1])
  expect(after.log.filter((e: { data?: { roll?: unknown } }) => e.data?.roll)).toHaveLength(1)
  await d.getByLabel('Chiudi', { exact: true }).click(); await expect(dice.getByRole('button', { name: /^Tira danni/ })).toBeDisabled()
  d = await open(page); await expect(d.getByRole('combobox', { name: 'Bersaglio di Colpo Crudele', exact: true }).locator('option[value="a"]')).toHaveJSProperty('disabled', true)
  await d.getByRole('combobox', { name: 'Bersaglio di Colpo Crudele', exact: true }).selectOption('b'); await confirm(d)
  await d.getByRole('button', { name: 'Spendi 1 Speranza e riduci la Paura di 1', exact: true }).click(); await d.getByLabel('Chiudi', { exact: true }).click()
  after = await read(page); expect(after.fear).toBe(2); expect(after.pcs[0].hope).toBe(before.pcs[0].hope - 2); expect(after.combat).toEqual(before.combat)
  await expect(page.getByRole('button', { name: 'Colpo Crudele…', exact: true })).toBeDisabled()
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
  await page.reload(); expect((await read(page)).pcs[0].effects.filter((e: { id: string }) => e.id.startsWith('dread:cruel-strike:'))).toHaveLength(2)
})
test('Colpo Crudele richiede l’attivazione esplicita sulla carta, conservata dopo reload', async ({ page }) => {
  const dice = await seed(page, false); await dice.getByRole('button', { name: /^Tira danni/ }).click()
  await expect(page.getByRole('button', { name: 'Colpo Crudele…', exact: true })).toHaveCount(0)
  await dice.getByLabel('Chiudi', { exact: true }).click(); await page.goto('/#/pg/p/origini')
  await page.getByLabel('Automatismi verificati · Colpo Crudele', { exact: true }).click()
  const c = page.getByRole('alertdialog', { name: 'Attivare gli automatismi di Colpo Crudele?', exact: true })
  await expect(c).toContainText('Nessun costo automatico al solo tiro per colpire')
  await c.getByRole('button', { name: 'Attiva automatismi', exact: true }).click(); await page.reload()
  await expect(page.getByLabel('Automatismi verificati · Colpo Crudele', { exact: true })).toBeChecked()
  expect((await read(page)).pcs[0].domainCards[0].mechanic).toBe('dread-cruel-strike')
})
test('Paura esaurita non propone una spesa senza conseguenza', async ({ page }) => {
  const dice = await seed(page, true, 0); await dice.getByRole('button', { name: /^Tira danni/ }).click()
  await expect(page.getByRole('button', { name: 'Colpo Crudele…', exact: true })).toBeDisabled()
  expect((await read(page)).pcs[0].hope).toBe(5)
})
test('Paura modificata altrove: dialogo obsoleto non paga né sovrascrive il tavolo', async ({ page, context }) => {
  const dice = await seed(page); await dice.getByRole('button', { name: /^Tira danni/ }).click(); const d = await open(page); await confirm(d)
  const other = await context.newPage(); await other.goto('/#/sessione')
  await other.evaluate(() => localStorage.setItem('daggerheart-gm-helper:fear', '1')); await other.close()
  const before = await read(page)
  await d.getByRole('button', { name: 'Spendi 1 Speranza e riduci la Paura di 1', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra'); expect(await read(page)).toEqual(before)
})
