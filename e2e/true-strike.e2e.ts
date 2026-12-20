import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, options: { hope?: number; foundation?: boolean; courage?: boolean; primal?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ hope = 3, foundation = false, courage = false, primal = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pc = { ...base, id: 'p', name: 'Carnefice inventato', classId: 'assassin', subclass: 'Gilda dei Carnefici', subclassStage: foundation ? 'foundation' : 'mastery', coreRules: 'manual', level: 8, proficiency: 3, hope, traits: { ...base.traits, agility: 3 }, notes: 'GM_ONLY Colpo Preciso', primaryWeapon: { id: 'w', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: 'Melee', damage: 'd6+2', damageType: primal ? 'mag' : 'phy', burden: 1, feature: '' }, secondaryWeapon: null, ...(courage ? { multiclass: { classId: 'warrior', subclass: 'Chiamata del Coraggio', spellcastTrait: '' } } : primal ? { multiclass: { classId: 'sorcerer', subclass: 'Potere Primordiale', spellcastTrait: 'instinct' } } : {}) }
    localStorage.setItem(`${k}pcs`, JSON.stringify([pc])); localStorage.setItem(`${k}fear`, '4')
  }, options)
  await page.goto('/#/sessione'); await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  return page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
}
const read = (page: Page) => page.evaluate(() => { const k = 'daggerheart-gm-helper:'; return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), fear: Number(localStorage.getItem(`${k}fear`)), log: JSON.parse(localStorage.getItem(`${k}log`)!), lastRoll: JSON.parse(localStorage.getItem(`${k}lastRoll`)!) } })
async function attack(d: ReturnType<Page['getByRole']>, difficulty = '40') {
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary'); await d.getByLabel('Difficoltà', { exact: true }).fill(difficulty)
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check(); await d.getByLabel('Dado Speranza', { exact: true }).fill('2'); await d.getByLabel('Dado Paura', { exact: true }).fill('10')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
}
const consent = 'Confermo che questo attacco è fallito e Colpo Preciso non sia già stato usato'
const use = 'Colpo Preciso: spendi 1 Speranza e conferma il successo'

test('Colpo Preciso conserva Paura e dadi, abilita danni e Primo Colpo, privacy desktop', async ({ page, context }, info) => {
  const d = await seed(page); await attack(d); const before = await read(page)
  await expect(d.getByRole('button', { name: /^Tira danni/ })).toHaveCount(0)
  await expect(d.getByRole('button', { name: use, exact: true })).toBeDisabled()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`colpo-preciso-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByLabel(consent, { exact: true }).check(); await d.getByRole('button', { name: use, exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0].hope).toBe(before.pcs[0].hope - 1); expect(after.fear).toBe(before.fear)
  expect(after.lastRoll).toMatchObject({ total: before.lastRoll.total, hope: 2, fear: 10, kind: before.lastRoll.kind, ts: before.lastRoll.ts })
  expect(after.log.filter((e: { kind: string }) => e.kind === 'roll')).toEqual(before.log.filter((e: { kind: string }) => e.kind === 'roll'))
  expect(after.pcs[0].effects.some((e: { id: string }) => e.id === 'hf:true-strike:spent')).toBe(true)
  await expect(d.getByText('Successo con Paura', { exact: true })).toBeVisible()
  await expect(d.getByRole('button', { name: use, exact: true })).toHaveCount(0)
  await d.getByRole('button', { name: /^Tira danni/ }).click()
  await d.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('option', { name: 'Primo Colpo · danni doppi', exact: true })).toHaveCount(1)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY'); await expect(players.locator('body')).not.toContainText('Colpo Preciso')
  await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click(); await attack(d)
  await expect(d.getByRole('button', { name: use, exact: true })).toHaveCount(0)
})

test('Coraggio viene revocato insieme al costo; riserva insufficiente non consuma l’uso', async ({ page }) => {
  const d = await seed(page, { hope: 0, courage: true }); await attack(d)
  await d.getByRole('button', { name: 'Coraggio: conferma fallimento finale (+1 Speranza)', exact: true }).click()
  const before = await read(page); expect(before.pcs[0].hope).toBe(1)
  await d.getByLabel(consent, { exact: true }).check(); await d.getByRole('button', { name: use, exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Speranza'); expect(await read(page)).toEqual(before)
})

test('Speranza insufficiente senza Coraggio non paga e non cambia il risultato', async ({ page }) => {
  const d = await seed(page, { hope: 0 }); await attack(d); const before = await read(page)
  await d.getByLabel(consent, { exact: true }).check(); await d.getByRole('button', { name: use, exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Speranza'); expect(await read(page)).toEqual(before)
})

test('il successo convertito sopravvive ai bonus successivi anche restando sotto Difficoltà', async ({ page }) => {
  const d = await seed(page, { primal: true }); await attack(d)
  await d.getByLabel(consent, { exact: true }).check(); await d.getByRole('button', { name: use, exact: true }).click()
  await d.getByText('Capacità dopo il tiro azione', { exact: true }).click()
  await d.getByLabel('Confermo presupposti: azione sociale del Bardo o magia del Primordiale', { exact: true }).check()
  await d.getByRole('button', { name: 'Manipolare · 1 Stress, +2 al totale', exact: true }).click()
  await expect(d.getByText('Successo con Paura', { exact: true })).toBeVisible()
  await expect(d.getByRole('button', { name: /^Tira danni/ })).toBeEnabled()
  const after = await read(page); expect(after.lastRoll.total).toBeLessThan(40); expect(after.pcs[0].stressMarked).toBe(1)
})

test('la Base non offre Colpo Preciso', async ({ page }) => {
  const d = await seed(page, { foundation: true }); await attack(d)
  await expect(d.getByRole('button', { name: use, exact: true })).toHaveCount(0)
})

test('successo naturale e anteprima non offrono Colpo Preciso', async ({ page }) => {
  const d = await seed(page); await attack(d, '5'); await expect(d.getByRole('button', { name: use, exact: true })).toHaveCount(0)
  await d.getByLabel('Applica Speranza/Paura', { exact: true }).uncheck(); await attack(d)
  await expect(d.getByRole('button', { name: use, exact: true })).toHaveCount(0)
})

test('senza Difficoltà richiede fallimento confermato e rifiuta salvataggi concorrenti', async ({ page }) => {
  const d = await seed(page); await attack(d, '')
  await expect(d.getByRole('button', { name: use, exact: true })).toBeDisabled()
  await d.getByLabel(consent, { exact: true }).check()
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[0].hope = 1; localStorage.setItem(k, JSON.stringify(pcs)) })
  const before = await read(page); await d.getByRole('button', { name: use, exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('altra finestra'); expect(await read(page)).toEqual(before)
})

test('Coraggio è revocato insieme alla Speranza spesa e non può essere ripreso sul successo', async ({ page }) => {
  const d = await seed(page, { hope: 2, courage: true }); await attack(d)
  await d.getByRole('button', { name: 'Coraggio: conferma fallimento finale (+1 Speranza)', exact: true }).click()
  expect((await read(page)).pcs[0].hope).toBe(3)
  await d.getByLabel(consent, { exact: true }).check(); await d.getByRole('button', { name: use, exact: true }).click()
  expect((await read(page)).pcs[0].hope).toBe(1)
  await expect(d.getByRole('button', { name: 'Coraggio: conferma fallimento finale (+1 Speranza)', exact: true })).toHaveCount(0)
})

test('senza Difficoltà la conferma del fallimento permette la conversione e il danno', async ({ page }) => {
  const d = await seed(page); await attack(d, ''); const before = await read(page)
  await d.getByLabel(consent, { exact: true }).check(); await d.getByRole('button', { name: use, exact: true }).click()
  await expect(d.getByText('Successo con Paura', { exact: true })).toBeVisible()
  await expect(d.getByRole('button', { name: /^Tira danni/ })).toBeEnabled()
  expect((await read(page)).pcs[0].hope).toBe(before.pcs[0].hope - 1)
})

test('un conto già avanzato con il fallimento blocca la conversione senza pagamenti', async ({ page }) => {
  const d = await seed(page)
  await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:countdowns', JSON.stringify([{ id: 'clock', name: 'Conseguenza inventata', start: 6, current: 6, mode: 'standard', kind: 'consequence', longTerm: false, trigger: '', beats: {}, triggeredTimes: 0 }])))
  await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click(); await attack(d)
  await d.getByRole('button', { name: '−3', exact: true }).click()
  const before = await read(page)
  await d.getByLabel(consent, { exact: true }).check()
  await expect(d.getByRole('button', { name: use, exact: true })).toBeDisabled()
  await expect(d.getByText('Il conto di questo tiro è già avanzato.', { exact: false })).toBeVisible()
  expect(await read(page)).toEqual(before)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:countdowns')!)[0].current)).toBe(3)
})
