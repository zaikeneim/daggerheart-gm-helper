import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, options: { stance?: 'invigorating' | 'scary' | null; focus?: number; secondary?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ stance = 'invigorating', focus = 3, secondary = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const p = { ...base, id: 'p', name: 'Artista inventato', classId: secondary ? 'witch' : 'brawler', subclass: secondary ? 'Strega Liminale' : 'Artista Marziale', subclassStage: 'specialization', level: 5, proficiency: 2, coreRules: 'manual', hope: 3, hf: { activeStance: stance, stances: ['invigorating', 'reliable', 'scary'], focus }, traits: { ...base.traits, instinct: 3 }, primaryWeapon: { id: 'w', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Instinct', range: 'Far', damage: 'd6+2', damageType: 'phy', burden: 1, feature: '' }, secondaryWeapon: null, notes: 'GM_ONLY posa', ...(secondary ? { multiclass: { classId: 'brawler', subclass: 'Artista Marziale', spellcastTrait: '' } } : {}) }
    localStorage.setItem(`${k}pcs`, JSON.stringify([p, { ...base, id: 'other', name: 'Altro inventato', notes: 'GM_ONLY altro' }]))
    const template = { id: 't', name: 'Creatura inventata', source: 'custom', tier: 1, type: 'Standard', difficulty: 5, major: 10, severe: 20, hp: 5, stress: 1, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: '', experiences: [], features: [] }
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Bersaglio inventato', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: 'GM_ONLY avversario' }] }))
    localStorage.setItem(`${k}fear`, '4')
  }, options)
  await page.goto('/#/sessione'); await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  return page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
}
const read = (page: Page) => page.evaluate(() => { const k = 'daggerheart-gm-helper:'; return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), combat: JSON.parse(localStorage.getItem(`${k}combat`)!), fear: JSON.parse(localStorage.getItem(`${k}fear`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!) } })
async function attack(d: ReturnType<Page['getByRole']>, cannon = false) {
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption(cannon ? 'spirit' : 'primary')
  if (cannon) await d.getByLabel('Confermo un avversario entro Lontana per Cannone Spirituale', { exact: true }).check()
  await d.getByLabel('Difficoltà', { exact: true }).fill('5'); await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Dado Speranza', { exact: true }).fill('10'); await d.getByLabel('Dado Paura', { exact: true }).fill('2')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click(); await d.getByRole('button', { name: /^Tira danni/ }).click()
}
async function open(page: Page, kind = 'stance-invigorating') {
  await page.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true })
  await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption(kind)
  return d
}
async function apply(d: ReturnType<Page['getByRole']>) {
  await d.getByLabel('Confermo momento, portate e conseguenze non ancora applicate', { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
}

test('Rinvigorente: annullamento intatto, d4 fisico una volta, limite 6 e privacy', async ({ page, context }, info) => {
  const dice = await seed(page, { focus: 5 }); await attack(dice); const before = await read(page)
  let d = await open(page); await d.getByLabel('D4 Rinvigorente al tavolo', { exact: true }).fill('4')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`rinvigorente-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Chiudi', exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await open(page); await d.getByLabel('D4 Rinvigorente al tavolo', { exact: true }).fill('4'); await apply(d)
  const out = await read(page); expect(out.pcs[0].hf.focus).toBe(6); expect(out.pcs[0].hope).toBe(before.pcs[0].hope); expect(out.pcs[1]).toEqual(before.pcs[1]); expect(out.fear).toBe(before.fear)
  expect(out.combat.adversaries).toEqual(before.combat.adversaries)
  expect(out.log.filter((e: { kind: string }) => e.kind === 'roll')).toHaveLength(before.log.filter((e: { kind: string }) => e.kind === 'roll').length)
  await expect(dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
  await expect(dice.getByRole('button', { name: /^Tira danni/ })).toBeDisabled()
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

test('Rinvigorente: d4 non vincente non ricarica ma consuma la risoluzione', async ({ page }) => {
  const dice = await seed(page); await attack(dice); const d = await open(page)
  await d.getByLabel('D4 Rinvigorente al tavolo', { exact: true }).fill('3'); await apply(d)
  expect((await read(page)).pcs[0].hf.focus).toBe(3); await expect(dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
})

test('d4 invalido rifiutato senza risorse, poi correggibile senza riaprire', async ({ page }) => {
  const dice = await seed(page); await attack(dice); const before = await read(page), d = await open(page)
  await d.getByLabel('D4 Rinvigorente al tavolo', { exact: true }).fill('5'); await apply(d)
  await expect(d.getByRole('alert')).toContainText('d4 valido'); expect(await read(page)).toEqual(before)
  await d.getByLabel('D4 Rinvigorente al tavolo', { exact: true }).fill('4'); await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  expect((await read(page)).pcs[0].hf.focus).toBe(4)
})

test('Spaventosa: un solo Stress, secondo attacco con traboccamento e nessun danno ordinario', async ({ page }, info) => {
  const dice = await seed(page, { stance: 'scary' }); await attack(dice); const before = await read(page)
  let d = await open(page, 'stance-scary'); await d.getByLabel('Bersaglio originario dell’attacco', { exact: true }).selectOption('a')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`spaventosa-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await apply(d)
  let out = await read(page); expect(out.combat.adversaries[0]).toMatchObject({ stressMarked: 1, hpMarked: 0 }); expect(out.pcs[0]).toEqual(before.pcs[0]); expect(out.fear).toBe(before.fear)
  await attack(dice); d = await open(page, 'stance-scary'); await d.getByLabel('Bersaglio originario dell’attacco', { exact: true }).selectOption('a'); await apply(d)
  out = await read(page); expect(out.combat.adversaries[0]).toMatchObject({ stressMarked: 1, hpMarked: 1 }); expect(out.pcs[0].hf.focus).toBe(3)
})

test('Cannone Spirituale conserva Rinvigorente e non ripete il costo o i premi', async ({ page }) => {
  const dice = await seed(page, { focus: 2 }); await attack(dice, true)
  expect((await read(page)).pcs[0].hf.focus).toBe(1)
  const before = await read(page), d = await open(page); await d.getByLabel('D4 Rinvigorente al tavolo', { exact: true }).fill('4'); await apply(d)
  const out = await read(page); expect(out.pcs[0].hf.focus).toBe(2); expect(out.pcs[0].hope).toBe(before.pcs[0].hope); expect(out.fear).toBe(before.fear)
})

test('posa conosciuta ma non attiva non concede il beneficio al tiro', async ({ page }) => {
  const dice = await seed(page, { stance: null }); await attack(dice)
  await expect(dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
  expect((await read(page)).pcs[0].hf.focus).toBe(3)
})

test('Artista multiclasse: le pose della Base restano utilizzabili', async ({ page }) => {
  const dice = await seed(page, { secondary: true }); await attack(dice)
  const d = await open(page); await d.getByLabel('D4 Rinvigorente al tavolo', { exact: true }).fill('4'); await apply(d)
  expect((await read(page)).pcs[0].hf.focus).toBe(4)
})

test('posa: salvataggio concorrente blocca la conseguenza senza sovrascrivere', async ({ page }) => {
  const dice = await seed(page); await attack(dice); const d = await open(page)
  await d.getByLabel('D4 Rinvigorente al tavolo', { exact: true }).fill('4')
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[0].hf.focus = 1; localStorage.setItem(k, JSON.stringify(pcs)) })
  const before = await read(page); await apply(d)
  await expect(d.getByRole('alert')).toContainText('altra finestra'); expect(await read(page)).toEqual(before)
})

test('l’anteprima senza risorse non concede Focus o Stress dalle pose', async ({ page }) => {
  const dice = await seed(page); await dice.getByLabel('Applica Speranza/Paura', { exact: true }).uncheck(); const before = await read(page)
  await attack(dice)
  await expect(dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
  const out = await read(page); expect(out.pcs).toEqual(before.pcs); expect(out.combat).toEqual(before.combat); expect(out.fear).toBe(before.fear)
})

test('il pannello mostra il valore del d4 anche senza recupero di Focus', async ({ page }) => {
  const dice = await seed(page); await attack(dice); const d = await open(page)
  await d.getByLabel('D4 Rinvigorente al tavolo', { exact: true }).fill('3'); await apply(d)
  await expect(dice.getByText('Posa Rinvigorente · d4 Focus: d4 3, Focus 3 → 3', { exact: true })).toBeVisible()
})

test('Spaventosa conserva il bersaglio anche aprendo un’altra conseguenza', async ({ page }) => {
  await seed(page, { stance: 'scary' })
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); Object.assign(pcs[1], { classId: 'druid', subclass: 'Custode degli Elementi', subclassStage: 'specialization', level: 5, classState: { channel: { element: 'fire', aura: true, allies: [] } } }); localStorage.setItem(k, JSON.stringify(pcs)) })
  await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true }); await attack(dice)
  let d = await open(page, 'stance-scary'); await d.getByLabel('Bersaglio originario dell’attacco', { exact: true }).selectOption('a'); await apply(d)
  await dice.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  d = page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true }); await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('fire-aura')
  await expect(d.getByLabel('Bersaglio originario dell’attacco', { exact: true })).toHaveValue('a'); await expect(d.getByLabel('Bersaglio originario dell’attacco', { exact: true })).toBeDisabled()
})
