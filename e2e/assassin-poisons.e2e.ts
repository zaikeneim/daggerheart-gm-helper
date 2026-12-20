import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, stage = 'foundation', tokens = 3, secondary = false, marked = false) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ stage, tokens, secondary, marked }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const weapon = { id: 'w', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd6+2', damageType: 'phy', burden: 1, feature: '' }
    const pc = { ...base, id: 'p', name: 'Eroe inventato', classId: secondary ? 'witch' : 'assassin', subclass: secondary ? 'Strega Liminale' : 'Gilda degli Avvelenatori', subclassStage: stage, level: 8, hope: 3, hf: { toxins: tokens, talismanTokens: 5 }, primaryWeapon: weapon, notes: 'GM_ONLY percorso privato', ...(secondary ? { multiclass: { classId: 'assassin', subclass: 'Gilda degli Avvelenatori', spellcastTrait: 'knowledge' } } : {}) }
    localStorage.setItem(`${k}pcs`, JSON.stringify([pc]))
    const template = { id: 't', name: 'Guardia inventata', source: 'custom', tier: 1, type: 'Standard', difficulty: 5, major: 18, severe: 27, hp: 8, stress: 3, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: '', experiences: [{ name: 'Esperienza privata inventata', bonus: 2 }], features: [] }
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Sentinella inventata', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: 'GM_ONLY mostro', marks: marked ? [{ kind: 'markedForDeath', pcId: 'p', tier: 3 }] : [] }] }))
    localStorage.setItem(`${k}fear`, '4')
  }, { stage, tokens, secondary, marked })
  await page.goto('/#/sessione'); await page.reload()
}
const read = (p: Page) => p.evaluate(() => { const k = 'daggerheart-gm-helper:'; return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), combat: JSON.parse(localStorage.getItem(`${k}combat`)!), fear: JSON.parse(localStorage.getItem(`${k}fear`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!) } })
async function attack(page: Page) {
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary'); await d.getByLabel('Difficoltà', { exact: true }).fill('5')
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check(); await d.getByLabel('Dado Speranza', { exact: true }).fill('10'); await d.getByLabel('Dado Paura', { exact: true }).fill('2')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click(); await d.getByRole('button', { name: /^Tira danni/ }).click()
  return d
}
async function poisons(page: Page) {
  await page.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true })
  await d.getByLabel('Capacità da risolvere', { exact: true }).selectOption('assassin-poison')
  await d.getByLabel('Bersaglio originario dell’attacco', { exact: true }).selectOption('a')
  return d
}
async function confirm(d: ReturnType<Page['getByRole']>) {
  await d.getByLabel('Confermo che il bersaglio possa subire i veleni selezionati', { exact: true }).check()
  await d.getByLabel('Confermo momento, portate e conseguenze non ancora applicate', { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
}

test('Base: selezione, annullamento intatto, costo unico e fonte distinta senza proiezione GM', async ({ page, context }, info) => {
  await seed(page); const dice = await attack(page), before = await read(page)
  let d = await poisons(page)
  await expect(d.getByLabel('Primo veleno', { exact: true }).locator('option')).toHaveCount(4)
  await d.getByLabel('Primo veleno', { exact: true }).selectOption('petal')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`veleni-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Chiudi', exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await poisons(page); await d.getByLabel('Primo veleno', { exact: true }).selectOption('petal'); await confirm(d)
  const out = await read(page); expect(out.pcs[0].hf.toxins).toBe(2); expect(out.pcs[0].hope).toBe(before.pcs[0].hope); expect(out.fear).toBe(before.fear)
  expect(out.combat.adversaries[0].effects[0].conditions).toEqual(['vulnerable']); expect(out.combat.adversaries[0].hpMarked).toBe(0)
  expect(out.log.filter((e: { kind: string }) => e.kind === 'roll')).toHaveLength(before.log.filter((e: { kind: string }) => e.kind === 'roll').length)
  await expect(dice.getByRole('button', { name: /^Tira danni/ })).toBeDisabled()
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})
test('Maestria e Zanne: due tossine, d6 fisico e Dado Paura originale, nessun secondo danno', async ({ page }, info) => {
  await seed(page, 'mastery', 3, false, true); await attack(page); const before = await read(page), d = await poisons(page)
  await expect(d.getByLabel('Primo veleno', { exact: true }).locator('option')).toHaveCount(9)
  await d.getByLabel('Primo veleno', { exact: true }).selectOption('leech'); await d.getByLabel('Secondo veleno · Zanne Gemelle', { exact: true }).selectOption('leaf')
  await d.getByLabel('D6 di Erba al tavolo', { exact: true }).fill('4')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`zanne-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await confirm(d)
  const out = await read(page); expect(out.pcs[0].hf.toxins).toBe(1); expect(out.combat.adversaries[0].hpMarked).toBe(0)
  expect(JSON.stringify(out.log)).toContain('d6 aggiuntivo 4'); expect(JSON.stringify(out.log)).toContain('Dado Paura originale +2')
  expect(out.pcs[0].hope).toBe(before.pcs[0].hope); expect(out.fear).toBe(before.fear)
})
test('Zanne con una sola tossina non applica metà richiesta; si può scegliere un solo veleno', async ({ page }) => {
  await seed(page, 'specialization', 1, false, true); await attack(page); const before = await read(page), d = await poisons(page)
  await d.getByLabel('Primo veleno', { exact: true }).selectOption('vine'); await d.getByLabel('Secondo veleno · Zanne Gemelle', { exact: true }).selectOption('root'); await confirm(d)
  await expect(d.getByRole('alert')).toContainText('Servono 2 tossine'); expect(await read(page)).toEqual(before)
  await d.getByLabel('Secondo veleno · Zanne Gemelle', { exact: true }).selectOption(''); await d.getByRole('button', { name: 'Conferma capacità e costo', exact: true }).click()
  expect((await read(page)).pcs[0].hf.toxins).toBe(0)
  await page.getByRole('complementary', { name: 'Tiro di dadi', exact: true }).getByRole('button', { name: 'Chiudi', exact: true }).click(); await page.goto('/#/scontro')
  await page.getByRole('button', { name: 'Attacca', exact: true }).click()
  const attackDialog = page.getByRole('dialog', { name: 'Sentinella inventata attacca', exact: true })
  await expect(attackDialog.getByRole('button', { name: 'Svantaggio', exact: true })).toHaveClass('active')
  await expect(attackDialog.getByText('Viticcio della Mezzanotte: svantaggio', { exact: true })).toBeVisible()
  await attackDialog.getByRole('button', { name: 'Chiudi', exact: true }).click()
  await page.getByRole('button', { name: 'Libera con 1 Stress', exact: true }).click()
  const out = await read(page); expect(out.combat.adversaries[0].stressMarked).toBe(1); expect(out.combat.adversaries[0].hpMarked).toBe(0)
  expect(out.combat.adversaries[0].marks.some((m: { kind: string }) => m.kind === 'attackPoison')).toBe(false)
})
test('Assassino secondario: solo tre veleni, nessuna Maestria ereditata e talismano intatto', async ({ page }) => {
  await seed(page, 'mastery', 3, true); await attack(page); const d = await poisons(page)
  await expect(d.getByLabel('Primo veleno', { exact: true }).locator('option')).toHaveCount(4)
  await expect(d.getByLabel('Secondo veleno · Zanne Gemelle', { exact: true })).toHaveCount(0)
  await d.getByLabel('Primo veleno', { exact: true }).selectOption('spore'); await confirm(d)
  const out = await read(page); expect(out.pcs[0].hf.toxins).toBe(2); expect(out.pcs[0].hf.talismanTokens).toBe(5); expect(out.combat.adversaries[0].stressMarked).toBe(1)
})
test('veleno: salvataggio modificato altrove blocca senza spesa né sovrascrittura', async ({ page }) => {
  await seed(page); await attack(page); const d = await poisons(page)
  await d.getByLabel('Primo veleno', { exact: true }).selectOption('petal')
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[0].hf.toxins = 1; localStorage.setItem(k, JSON.stringify(pcs)) })
  await confirm(d); await expect(d.getByRole('alert')).toContainText('altra finestra')
  const out = await read(page); expect(out.pcs[0].hf.toxins).toBe(1); expect(out.combat.adversaries[0].effects ?? []).toHaveLength(0)
})
test('Spina: due d20 fisici, una Paura e fine scena conservando Viticcio e Marchio', async ({ page }, info) => {
  await seed(page, 'mastery')
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:combat', c = JSON.parse(localStorage.getItem(k)!); c.adversaries[0].marks = ['blighted', 'reactionPoison', 'attackPoison', 'markedForDeath'].map((kind) => ({ kind, pcId: 'p', tier: 3 })); localStorage.setItem(k, JSON.stringify(c)) })
  await page.goto('/#/scontro'); await page.reload(); await page.getByRole('button', { name: 'Opportunità / Esperienze…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Reazioni · Sentinella inventata', exact: true })
  await d.getByRole('combobox', { name: 'Procedura', exact: true }).selectOption('reaction'); await d.getByLabel('Dadi della procedura tirati al tavolo', { exact: true }).check()
  await d.getByLabel('D20 della reazione', { exact: true }).fill('19'); await d.getByLabel('Secondo d20 · Spina Cadaverica', { exact: true }).fill('3')
  await d.getByLabel('Confermo pertinenza dell’Esperienza e momento del tiro', { exact: true }).check()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`spina-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Spendi 1 Paura e tira la reazione', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('reazione 5 vs 15'); expect((await read(page)).fear).toBe(3)
  await d.getByRole('button', { name: 'Chiudi', exact: true }).click(); await page.goto('/#/sessione'); await page.getByRole('button', { name: 'Nuova scena', exact: true }).click()
  expect((await read(page)).combat.adversaries[0].marks.map((m: { kind: string }) => m.kind)).toEqual(['attackPoison', 'markedForDeath'])
})
test('reazione con Esperienza: dialogo obsoleto non paga o sovrascrive la Paura', async ({ page }) => {
  await seed(page); await page.goto('/#/scontro'); await page.getByRole('button', { name: 'Opportunità / Esperienze…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Reazioni · Sentinella inventata', exact: true })
  await d.getByRole('combobox', { name: 'Procedura', exact: true }).selectOption('reaction'); await d.getByLabel('Confermo pertinenza dell’Esperienza e momento del tiro', { exact: true }).check()
  await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:fear', '2'))
  const before = await read(page)
  await d.getByRole('button', { name: 'Spendi 1 Paura e tira la reazione', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('altra finestra'); expect(await read(page)).toEqual(before)
})
