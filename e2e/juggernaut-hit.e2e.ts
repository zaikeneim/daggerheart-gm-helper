import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, options: { stage?: boolean; hope?: number; secondary?: boolean; broken?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ stage = true, hope = 3, secondary = false, broken = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const p = { ...base, id: 'p', name: 'Juggernaut inventato', classId: secondary ? 'wizard' : 'brawler', subclass: secondary ? 'Scuola della Conoscenza' : 'Juggernaut', subclassStage: secondary ? 'mastery' : 'foundation', coreRules: 'manual', level: 5, proficiency: 2, hope, traits: { ...base.traits, strength: 3 }, notes: 'GM_ONLY proprietario', primaryWeapon: { id: 'w', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Strength', range: 'Melee', damage: 'd6+2', damageType: 'phy', burden: 1, feature: '' }, secondaryWeapon: null, ...(secondary ? { multiclass: { classId: 'brawler', subclass: 'Juggernaut', spellcastTrait: '' } } : {}) }
    localStorage.setItem(`${k}pcs`, JSON.stringify([p, { ...base, id: 'other', name: 'Altro inventato', notes: 'GM_ONLY altro' }]))
    const template = { id: 't', name: 'Creatura inventata', source: 'custom', tier: 1, type: 'Standard', difficulty: 5, major: 10, severe: 20, hp: 5, stress: 1, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: '', experiences: [], features: [] }
    const s = { zones: [{ id: 'z1', name: 'Spazio inventato', feature: '' }, { id: 'z2', name: 'Altro spazio inventato', feature: '' }], where: { p: 'z1', other: 'z2', ...(!broken ? { a: 'z1' } : {}), b: 'z2' }, engaged: [['p', 'a'], ['other', 'b']], ranges: { '["a","other"]': 'Far' }, airborne: ['a'] }
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, ...(stage ? { stage: s } : {}), adversaries: ['a', 'b'].map((id) => ({ id, label: `Bersaglio ${id} inventato`, template: { ...template, id: `t${id}` }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: 'GM_ONLY nemico' })) }))
    localStorage.setItem(`${k}fear`, '4')
  }, options)
  await page.goto('/#/sessione'); await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  return page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
}
const read = (p: Page) => p.evaluate(() => { const k = 'daggerheart-gm-helper:'; return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), combat: JSON.parse(localStorage.getItem(`${k}combat`)!), fear: JSON.parse(localStorage.getItem(`${k}fear`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!) } })
async function attack(d: ReturnType<Page['getByRole']>, hope = '10', fear = '2', difficulty = '5') {
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary'); await d.getByLabel('Difficoltà', { exact: true }).fill(difficulty)
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check(); await d.getByLabel('Dado Speranza', { exact: true }).fill(hope); await d.getByLabel('Dado Paura', { exact: true }).fill(fear)
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  if (!difficulty) await d.getByLabel('Confermo che l’attacco senza Difficoltà ha colpito', { exact: true }).check()
  await d.getByRole('button', { name: /^Tira danni/ }).click()
}
async function open(page: Page, push = false) {
  await page.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true })
  await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('juggernaut-overwhelm')
  await d.getByLabel('Bersaglio originario dell’attacco', { exact: true }).selectOption('a')
  if (push) await d.getByLabel('Conseguenza di Sopraffare', { exact: true }).selectOption('push')
  return d
}
const consent = 'Confermo destinazione Ravvicinata dal Juggernaut e spinta consentita dal GM'
async function apply(d: ReturnType<Page['getByRole']>) {
  await d.getByLabel('Confermo momento, portate e conseguenze non ancora applicate', { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
}

test('Sopraffare: annullamento intatto, Speranza e Stress una volta, nessun danno o premio duplicato', async ({ page, context }, info) => {
  const dice = await seed(page); await attack(dice); const before = await read(page)
  let d = await open(page)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`sopraffare-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Chiudi', exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await open(page); await apply(d)
  const out = await read(page); expect(out.pcs[0].hope).toBe(before.pcs[0].hope - 1); expect(out.pcs[1]).toEqual(before.pcs[1]); expect(out.fear).toBe(before.fear)
  expect(out.combat.adversaries[0]).toMatchObject({ hpMarked: 0, stressMarked: 1 }); expect(out.combat.stage).toEqual(before.combat.stage)
  expect(out.log.filter((e: { kind: string }) => e.kind === 'roll')).toHaveLength(before.log.filter((e: { kind: string }) => e.kind === 'roll').length)
  await expect(dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

test('spinta confermata: pagamento unico, distanza assegnata, volo e altre coppie conservati', async ({ page }, info) => {
  const dice = await seed(page); await attack(dice); const before = await read(page), d = await open(page, true)
  await apply(d); await expect(d.getByRole('alert')).toContainText('destinazione'); expect(await read(page)).toEqual(before)
  await d.getByLabel(consent, { exact: true }).check()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`spinta-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  const out = await read(page); expect(out.pcs[0].hope).toBe(before.pcs[0].hope - 1); expect(out.combat.adversaries).toEqual(before.combat.adversaries)
  expect(out.combat.stage.ranges['["a","p"]']).toBe('Close'); expect(out.combat.stage.ranges['["a","other"]']).toBe('Far')
  expect(out.combat.stage.engaged).toEqual([['other', 'b']]); expect(out.combat.stage.airborne).toEqual(['a']); expect(out.combat.stage.where).toEqual(before.combat.stage.where)
})

test('Teatro chiuso: la spinta paga ma non crea zone o false posizioni', async ({ page }) => {
  const dice = await seed(page, { stage: false }); await attack(dice); const d = await open(page, true)
  await d.getByLabel(consent, { exact: true }).check(); await apply(d)
  const out = await read(page); expect(out.pcs[0].hope).toBe(3); expect(out.combat.stage).toBeUndefined()
  await expect(dice.getByText(/Teatro non aperto automaticamente/)).toBeVisible()
})

test('Speranza insufficiente non infligge Stress né muove il bersaglio', async ({ page }) => {
  const dice = await seed(page, { hope: 0 }); await attack(dice, '2', '10'); const before = await read(page), d = await open(page)
  await apply(d); await expect(d.getByRole('alert')).toContainText('Speranza'); expect(await read(page)).toEqual(before)
})

test('Juggernaut secondario: capacità Base senza ereditare lo stadio della primaria', async ({ page }) => {
  const dice = await seed(page, { secondary: true }); await attack(dice); const d = await open(page); await apply(d)
  const out = await read(page); expect(out.pcs[0].hope).toBe(3); expect(out.combat.adversaries[0].stressMarked).toBe(1)
})

test('posizione mancante blocca la spinta prima della Speranza, Stress resta scegliibile', async ({ page }) => {
  const dice = await seed(page, { broken: true }); await attack(dice); const before = await read(page), d = await open(page, true)
  await d.getByLabel(consent, { exact: true }).check(); await apply(d)
  await expect(d.getByRole('alert')).toContainText('posizioni'); expect(await read(page)).toEqual(before)
  await d.getByLabel('Conseguenza di Sopraffare', { exact: true }).selectOption('stress'); await apply(d)
  expect((await read(page)).pcs[0].hope).toBe(before.pcs[0].hope - 1)
})

test('Sopraffare: salvataggio concorrente blocca effetto e costo', async ({ page }) => {
  const dice = await seed(page); await attack(dice); const d = await open(page)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[0].hope = 1; localStorage.setItem(k, JSON.stringify(pcs)) })
  const before = await read(page); await apply(d); await expect(d.getByRole('alert')).toContainText('altra finestra'); expect(await read(page)).toEqual(before)
})

test('senza Difficoltà richiede la conferma distinta del colpo prima di Sopraffare', async ({ page }) => {
  const dice = await seed(page); await attack(dice, '10', '2', ''); const before = await read(page), d = await open(page)
  await apply(d); await expect(d.getByRole('alert')).toContainText('colpo riuscito'); expect(await read(page)).toEqual(before)
  await d.getByLabel('Confermo che l’attacco senza Difficoltà è riuscito', { exact: true }).check(); await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  expect((await read(page)).pcs[0].hope).toBe(before.pcs[0].hope - 1)
})

test('Sopraffare conserva il bersaglio per le altre conseguenze del medesimo attacco', async ({ page }) => {
  await seed(page)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); Object.assign(pcs[1], { classId: 'druid', subclass: 'Custode degli Elementi', subclassStage: 'specialization', level: 5, classState: { channel: { element: 'fire', aura: true, allies: [] } } }); localStorage.setItem(k, JSON.stringify(pcs)) })
  await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true }); await attack(dice)
  let d = await open(page); await apply(d)
  await dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  d = page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true }); await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('fire-aura')
  await expect(d.getByLabel('Bersaglio originario dell’attacco', { exact: true })).toHaveValue('a'); await expect(d.getByLabel('Bersaglio originario dell’attacco', { exact: true })).toBeDisabled()
})
