import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, stage = 'specialization', focus = 2, secondary = false) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ stage, focus, secondary }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const p = { ...base, id: 'p', name: 'Artista inventato', classId: secondary ? 'witch' : 'brawler', subclass: secondary ? 'Strega Liminale' : 'Artista Marziale', subclassStage: stage, level: 8, proficiency: 2, coreRules: 'manual', hope: 3, hf: { focus }, traits: { ...base.traits, instinct: 3, knowledge: 4 }, spellcastTrait: 'knowledge', notes: 'GM_ONLY appunti', primaryWeapon: null, secondaryWeapon: null, armor: { id: 'invented', name: 'Armatura inventata', source: 'custom', tier: 1, baseScore: 3, baseMajor: 5, baseSevere: 10, feature: '+7 ai Tiri Incantesimo' }, ...(secondary ? { multiclass: { classId: 'brawler', subclass: 'Artista Marziale', spellcastTrait: '' } } : {}) }
    localStorage.setItem(`${k}pcs`, JSON.stringify([p, { ...base, id: 'other', name: 'Altro inventato', notes: 'GM_ONLY altro' }])); localStorage.setItem(`${k}fear`, '4')
  }, { stage, focus, secondary })
  await page.goto('/#/sessione'); await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  return page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
}

test('Cannone della Specializzazione disponibile senza un’arma equipaggiata', async ({ page }) => {
  const d = await seed(page)
  await expect(d.getByLabel('Attacco con arma', { exact: true }).locator('option[value="spirit"]')).toHaveCount(1)
})

const read = (p: Page) => p.evaluate(() => { const k = 'daggerheart-gm-helper:'; return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), fear: JSON.parse(localStorage.getItem(`${k}fear`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!) } })
const consent = 'Confermo un avversario entro Lontana per Cannone Spirituale'
async function values(d: ReturnType<Page['getByRole']>, hope = '10', fear = '2') {
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Dado Speranza', { exact: true }).fill(hope); await d.getByLabel('Dado Paura', { exact: true }).fill(fear)
}

test('Istinto, pagamento unico e danno magico catturato anche cambiando i controlli', async ({ page, context }, info) => {
  const d = await seed(page), before = await read(page)
  await d.getByLabel('Tiro da incantatore', { exact: false }).check()
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('spirit')
  await expect(d.getByLabel('Tratto', { exact: true })).toHaveValue('instinct')
  await expect(d.getByLabel('Tratto', { exact: true })).toBeDisabled()
  await expect(d.getByLabel('Tiro da incantatore', { exact: false })).toBeDisabled()
  await d.getByLabel(consent, { exact: true }).check(); await values(d)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`cannone-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(d.getByRole('status').first()).toContainText('15')
  let out = await read(page); expect(out.pcs[0].hf.focus).toBe(1); expect(out.pcs[0].hope).toBe(4); expect(out.fear).toBe(4); expect(out.pcs[1]).toEqual(before.pcs[1])
  await expect(d.getByLabel(consent, { exact: true })).not.toBeChecked()
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('')
  await d.getByRole('button', { name: 'Tira danni 2d20+3', exact: true }).click()
  await expect(d.getByRole('status').last()).toContainText('magici')
  await d.getByRole('button', { name: 'Tira danni 2d20+3', exact: true }).click()
  out = await read(page); expect(out.pcs[0].hf.focus).toBe(1)
  expect(out.log.filter((e: { text: string }) => e.text.includes('1 Focus prima del tiro'))).toHaveLength(1)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

test('fallire paga comunque il Focus, non offre danni e applica la Paura una volta', async ({ page }) => {
  const d = await seed(page); await d.getByLabel('Attacco con arma', { exact: true }).selectOption('spirit')
  await d.getByLabel(consent, { exact: true }).check(); await d.getByLabel('Difficoltà', { exact: true }).fill('100'); await values(d, '2', '10')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  expect((await read(page)).pcs[0].hf.focus).toBe(1); expect((await read(page)).fear).toBe(5)
  await expect(d.getByRole('button', { name: /^Tira danni/ })).toHaveCount(0)
})

test('critico e nessuna Combo per un attacco senza arma', async ({ page }) => {
  const d = await seed(page); await d.getByLabel('Attacco con arma', { exact: true }).selectOption('spirit'); await d.getByLabel(consent, { exact: true }).check(); await values(d, '5', '5')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click(); await d.getByRole('button', { name: /^Tira danni 2d20\+3/ }).click()
  await expect(d.getByRole('status').last()).toContainText('40 (crit)'); await expect(d.getByRole('status').last()).toContainText('magici')
  await expect(d.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
  expect((await read(page)).pcs[0].hf.focus).toBe(1)
})

test('portata, risorse e reazione bloccano il tiro senza spese parziali', async ({ page }) => {
  const d = await seed(page); await d.getByLabel('Attacco con arma', { exact: true }).selectOption('spirit'); await values(d)
  const roll = d.getByRole('button', { name: 'Registra il tiro', exact: true }), before = await read(page)
  await expect(roll).toBeDisabled(); await expect(d.getByRole('alert')).toContainText('avversario')
  await d.getByLabel(consent, { exact: true }).check(); await d.getByLabel('Tiro di reazione', { exact: true }).check(); await expect(roll).toBeDisabled()
  await d.getByLabel('Tiro di reazione', { exact: true }).uncheck(); await d.getByLabel('Applica Speranza/Paura', { exact: true }).uncheck(); await expect(roll).toBeDisabled()
  expect(await read(page)).toEqual(before)
})

test('senza Difficoltà richiede conferma del colpo prima dei danni, non un secondo Focus', async ({ page }) => {
  const d = await seed(page); await d.getByLabel('Attacco con arma', { exact: true }).selectOption('spirit'); await d.getByLabel(consent, { exact: true }).check(); await d.getByLabel('Difficoltà', { exact: true }).fill(''); await values(d)
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  const damage = d.getByRole('button', { name: /^Tira danni/ }); await expect(damage).toBeDisabled()
  await d.getByLabel('Confermo che l’attacco senza Difficoltà ha colpito', { exact: true }).check(); await damage.click()
  expect((await read(page)).pcs[0].hf.focus).toBe(1)
})

for (const [stage, focus, secondary] of [['foundation', 2, false], ['mastery', 2, true], ['specialization', 0, false]] as const) {
  test(`fonte o riserva non valida: ${stage}, Focus ${focus}, secondaria ${secondary}`, async ({ page }) => {
    const d = await seed(page, stage, focus, secondary)
    const option = d.getByLabel('Attacco con arma', { exact: true }).locator('option[value="spirit"]')
    if (focus) expect(await option.count()).toBe(0)
    else { await d.getByLabel('Attacco con arma', { exact: true }).selectOption('spirit'); await d.getByLabel(consent, { exact: true }).check(); await values(d); await expect(d.getByRole('button', { name: 'Registra il tiro', exact: true })).toBeDisabled(); await expect(d.getByRole('alert')).toContainText('Focus insufficiente') }
  })
}

test('un salvataggio concorrente blocca il pagamento prima del tiro', async ({ page }) => {
  const d = await seed(page); await d.getByLabel('Attacco con arma', { exact: true }).selectOption('spirit'); await d.getByLabel(consent, { exact: true }).check(); await values(d)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[0].hf.focus = 1; localStorage.setItem(k, JSON.stringify(pcs)) })
  const before = await read(page); await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('altra finestra'); expect(await read(page)).toEqual(before); await expect(d.getByRole('status')).toHaveCount(0)
})

test('Cannone resta distinto da incantesimo e arma magica anche con Potere Primordiale', async ({ page }) => {
  await seed(page)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[0].multiclass = { classId: 'sorcerer', subclass: 'Potere Primordiale', spellcastTrait: 'instinct' }; localStorage.setItem(k, JSON.stringify(pcs)) })
  await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('spirit'); await d.getByLabel(consent, { exact: true }).check(); await values(d)
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(d.locator('summary').filter({ hasText: 'Capacità dopo il tiro azione' })).toHaveCount(0)
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption(''); await d.getByLabel('Tiro da incantatore', { exact: false }).check()
  await expect(d.locator('summary').filter({ hasText: 'Capacità dopo il tiro azione' })).toHaveCount(0)
  await d.getByRole('button', { name: 'Tira danni 2d20+3', exact: true }).click()
  await expect(d.getByRole('status').last()).toContainText('magici')
  await expect(d.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true })).toHaveCount(0)
})

test('un’arma magica conserva Manipolare con la stessa multiclasse', async ({ page }) => {
  await seed(page)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[0].multiclass = { classId: 'sorcerer', subclass: 'Potere Primordiale', spellcastTrait: 'instinct' }; pcs[0].primaryWeapon = { id: 'magic', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Instinct', range: 'Far', damage: 'd6+2', damageType: 'mag', burden: 1, feature: '' }; localStorage.setItem(k, JSON.stringify(pcs)) })
  await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary'); await values(d); await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(d.locator('summary').filter({ hasText: 'Capacità dopo il tiro azione' })).toBeVisible()
  await d.getByRole('button', { name: /^Tira danni/ }).click(); await d.getByRole('button', { name: 'Capacità sul danno già tirato…', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Capacità sul danno già tirato', exact: true })
  await expect(dialog.getByLabel('Capacità da risolvere', { exact: true }).locator('option[value^="primal-"]')).toHaveCount(2)
})
