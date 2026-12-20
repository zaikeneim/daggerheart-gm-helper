import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page, options: { hope?: number; stage?: string; secondaryClass?: boolean; magic?: boolean; reprisal?: boolean; unarmed?: boolean; war?: boolean } = {}) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((options) => {
    const prefix = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${prefix}pcs`)!)[0]
    const weapon = { id: 'weapon', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: 'Melee', damage: '12', damageType: options.magic ? 'mag' : 'phy', burden: 1, feature: '' }
    const pc = { ...base, id: 'p', name: 'Juggernaut inventato', classId: options.secondaryClass ? 'wizard' : 'brawler', subclass: options.secondaryClass ? '' : 'Juggernaut', subclassStage: options.stage ?? 'specialization', level: 8, coreRules: 'manual', proficiency: 3, traits: { ...base.traits, agility: 0 }, hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: 3, hope: options.hope ?? 4, dead: false, unconscious: false, primaryWeapon: weapon, secondaryWeapon: { ...weapon, id: 'ranged', category: 'secondary', range: 'Far' }, beastform: null, companion: null, classState: {}, hf: {}, resources: [], domainCards: [], effects: options.reprisal ? [{ id: 'core:benefit:reprisal:a', name: 'Ritorsione inventata', source: 'GM', conditions: [], expires: 'scene' }] : [], experiences: [{ name: 'Strada inventata', bonus: 2 }], multiclass: options.secondaryClass ? { classId: 'brawler', subclass: 'Juggernaut', spellcastTrait: '' } : undefined }
    if (options.unarmed) { pc.primaryWeapon = null; pc.secondaryWeapon = null }
    if (options.war) { pc.coreRules = 'automatic'; pc.multiclass = { classId: 'wizard', subclass: 'Scuola della Guerra', spellcastTrait: 'knowledge' } }
    const other = { ...pc, id: 'q', name: 'Alleato inventato', classId: 'wizard', subclass: '', subclassStage: 'foundation', multiclass: undefined, hope: 2, effects: [] }
    const template = { id: 'enemy', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', activationLimit: 3, difficulty: 20, major: 5, severe: 10, hp: 6, stress: 6, atk: 0, damage: '8', damageType: 'phy', range: 'Melee', description: 'Descrizione originale inventata.', motives: '', attackName: 'Colpo inventato', experiences: [], features: [] }
    const enemies = ['a', 'b', 'd'].map((id, i) => ({ id, label: `Avversario ${id}`, template: { ...template, difficulty: [20, 10, 18][i] }, hpMarked: 1, stressMarked: 1, acted: false, defeated: false, tokens: 2, conditions: [], notes: 'PRIVATO: nota originale Circondato' }))
    const campaign = JSON.parse(localStorage.getItem(`${prefix}campaign`)!)
    campaign.notes = 'PRIVATO: nota originale Circondato'
    campaign.adventures = [{ adventureId: 'invented', title: 'Prova originale', status: 'active', pcIds: ['p', 'q'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${prefix}campaign`, JSON.stringify(campaign))
    localStorage.setItem(`${prefix}pcs`, JSON.stringify([pc, other]))
    localStorage.setItem(`${prefix}combat`, JSON.stringify({ id: 'combat', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: enemies }))
    localStorage.setItem(`${prefix}fear`, '4'); localStorage.setItem(`${prefix}log`, '[]'); localStorage.setItem(`${prefix}lastRoll`, 'null')
  }, options)
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await dice.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p')
  await dice.getByRole('combobox', { name: 'Attacco con arma', exact: true }).selectOption(options.unarmed ? 'brawler' : 'primary')
  await dice.getByRole('checkbox', { name: 'Dadi tirati al tavolo', exact: true }).check()
  return dice
}
const read = (page: Page) => page.evaluate(() => {
  const prefix = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${prefix}pcs`)!), combat: JSON.parse(localStorage.getItem(`${prefix}combat`)!), fear: Number(localStorage.getItem(`${prefix}fear`)), lastRoll: JSON.parse(localStorage.getItem(`${prefix}lastRoll`)!), log: JSON.parse(localStorage.getItem(`${prefix}log`)!) }
})
async function choose(dice: Locator) {
  await dice.getByRole('checkbox', { name: 'Usa Circondato in questo attacco', exact: true }).check()
  await dice.getByRole('combobox', { name: 'Bersaglio originario di Circondato', exact: true }).selectOption('a')
  const targets = dice.getByRole('group', { name: 'Bersagli aggiuntivi di Circondato', exact: true })
  await targets.getByRole('checkbox', { name: 'Avversario b', exact: true }).check()
  await targets.getByRole('checkbox', { name: 'Avversario d', exact: true }).check()
  await dice.getByRole('checkbox', { name: 'Confermo tutti i bersagli di Circondato entro Mischia', exact: true }).check()
}
async function roll(dice: Locator, hope = '8', fear = '2') {
  await dice.getByRole('spinbutton', { name: 'Dado Speranza', exact: true }).fill(hope)
  await dice.getByRole('spinbutton', { name: 'Dado Paura', exact: true }).fill(fear)
  await dice.getByRole('button', { name: /^Registra il tiro/ }).click()
}
async function damage(page: Page, dice: Locator) {
  await dice.getByRole('button', { name: /^Tira danni/ }).click()
  await dice.getByRole('button', { name: 'Circondato · applica danni aggiuntivi…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Circondato · danno ai bersagli aggiuntivi', exact: true })
}
async function apply(dialog: Locator) {
  await dialog.getByRole('checkbox', { name: 'Confermo danno condiviso, resistenze e conseguenze non ancora applicate', exact: true }).check()
  await dialog.getByRole('button', { name: 'Applica Circondato', exact: true }).click()
}

test('costo prima del tiro: manca l’originario ma colpisce un solo bersaglio aggiuntivo, una volta', async ({ page }) => {
  const dice = await seed(page), before = await read(page)
  await choose(dice)
  await expect(dice.getByRole('spinbutton', { name: 'Difficoltà', exact: true })).toHaveValue('20')
  await roll(dice)
  const rolled = await read(page)
  expect(rolled.pcs[0].hope).toBe(3); expect(rolled.pcs[0].stressMarked).toBe(3)
  expect(rolled.combat).toEqual(before.combat); expect(rolled.pcs[1]).toEqual(before.pcs[1])
  expect(rolled.log.filter((entry: { data?: { roll?: unknown } }) => entry.data?.roll)).toHaveLength(1)
  await expect(dice.getByRole('status').filter({ hasText: 'Circondato:' })).toContainText('Avversario b colpito; Avversario d mancato')
  const dialog = await damage(page, dice)
  await apply(dialog)
  await expect(dialog.getByRole('status')).toContainText('Circondato risolto')
  const after = await read(page)
  expect(after.combat.adversaries.map((a: { hpMarked: number }) => a.hpMarked)).toEqual([1, 4, 1])
  expect(after.pcs).toEqual(rolled.pcs); expect(after.fear).toBe(rolled.fear); expect(after.lastRoll).toEqual(rolled.lastRoll)
  expect(after.combat.resolvedEventIds).toHaveLength(1)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await expect(dice.getByRole('button', { name: 'Circondato applicato', exact: true })).toBeDisabled()
  await page.reload(); expect(await read(page)).toEqual(after)
})

test('tutti mancati: spende comunque le Speranze senza danni o un secondo premio', async ({ page }) => {
  const dice = await seed(page, { hope: 2 }), before = await read(page)
  await choose(dice); await roll(dice, '2', '3')
  const after = await read(page)
  expect(after.pcs[0].hope).toBe(0); expect(after.fear).toBe(5)
  expect(after.combat).toEqual(before.combat)
  await expect(dice.getByRole('status').filter({ hasText: 'Circondato:' })).toContainText('Avversario b mancato; Avversario d mancato')
  await expect(dice.getByRole('button', { name: /^Tira danni/ })).toHaveCount(0)
})

test('annullare la scelta non scrive; cambiare bersagli toglie la conferma Mischia', async ({ page }) => {
  const dice = await seed(page), before = await read(page)
  await choose(dice)
  await dice.getByRole('group', { name: 'Bersagli aggiuntivi di Circondato', exact: true }).getByRole('checkbox', { name: 'Avversario d', exact: true }).uncheck()
  await expect(dice.getByRole('checkbox', { name: 'Confermo tutti i bersagli di Circondato entro Mischia', exact: true })).not.toBeChecked()
  await dice.getByRole('checkbox', { name: 'Usa Circondato in questo attacco', exact: true }).uncheck()
  expect(await read(page)).toEqual(before)
})

test('costo composto con Esperienza e anteprima bloccano il tiro prima delle scritture', async ({ page }) => {
  const dice = await seed(page, { hope: 2 }), before = await read(page)
  await choose(dice)
  await dice.getByRole('checkbox', { name: 'Strada inventata +2', exact: true }).check()
  await expect(dice.getByRole('alert').filter({ hasText: 'Circondato' })).toContainText('Speranza insufficiente')
  await dice.getByRole('spinbutton', { name: 'Dado Speranza', exact: true }).fill('8')
  await dice.getByRole('spinbutton', { name: 'Dado Paura', exact: true }).fill('2')
  await expect(dice.getByRole('button', { name: /^Registra il tiro/ })).toBeDisabled()
  expect(await read(page)).toEqual(before)
  await dice.getByRole('checkbox', { name: 'Strada inventata +2', exact: true }).uncheck()
  await dice.getByRole('checkbox', { name: /Applica Speranza/ }).uncheck()
  await expect(dice.getByRole('alert').filter({ hasText: 'Circondato' })).toContainText('Applica Speranza/Paura')
  await expect(dice.getByRole('button', { name: /^Registra il tiro/ })).toBeDisabled()
  expect(await read(page)).toEqual(before)
})

test('Base e multiclasse non ottengono la Specializzazione dal solo livello', async ({ page }) => {
  for (const options of [{ stage: 'foundation' }, { secondaryClass: true }]) {
    const dice = await seed(page, options)
    await expect(dice.getByRole('checkbox', { name: 'Usa Circondato in questo attacco', exact: true })).toHaveCount(0)
    await dice.getByLabel('Chiudi', { exact: true }).click()
  }
})

test('critico con arma magica: resistenze per bersaglio e dialogo desktop senza overflow', async ({ page }, info) => {
  const dice = await seed(page, { magic: true, stage: 'mastery' })
  await choose(dice); await roll(dice, '6', '6')
  expect((await read(page)).pcs[0].hope).toBe(4)
  const dialog = await damage(page, dice)
  await dialog.getByRole('combobox', { name: 'Resistenza di Avversario b', exact: true }).selectOption('resistant')
  await dialog.getByRole('combobox', { name: 'Resistenza di Avversario d', exact: true }).selectOption('immune')
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dialog.screenshot({ path: info.outputPath(`circondato-${width}.png`) })
    const bounds = await dialog.boundingBox()
    expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await apply(dialog)
  expect((await read(page)).combat.adversaries.map((a: { hpMarked: number }) => a.hpMarked)).toEqual([1, 3, 1])
})

test('reazione: paga Circondato senza premi ordinari e cambio arma o attore azzera la scelta', async ({ page }) => {
  const dice = await seed(page)
  await choose(dice)
  await dice.getByRole('combobox', { name: 'Attacco con arma', exact: true }).selectOption('secondary')
  await expect(dice.getByRole('checkbox', { name: 'Usa Circondato in questo attacco', exact: true })).toHaveCount(0)
  await dice.getByRole('combobox', { name: 'Attacco con arma', exact: true }).selectOption('primary')
  await expect(dice.getByRole('checkbox', { name: 'Usa Circondato in questo attacco', exact: true })).not.toBeChecked()
  await choose(dice)
  await dice.getByRole('checkbox', { name: 'Tiro di reazione', exact: true }).check()
  await roll(dice)
  expect((await read(page)).pcs[0].hope).toBe(2)
  const dialog = await damage(page, dice); await apply(dialog)
  expect((await read(page)).pcs[0].hope).toBe(2)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await dice.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('q')
  await expect(dice.getByRole('button', { name: /Circondato applicato/ })).toHaveCount(0)
})

test('salvataggio concorrente prima del tiro o del danno blocca costo e conseguenze', async ({ page }) => {
  const dice = await seed(page)
  await choose(dice)
  await page.evaluate(() => { const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!); pcs[0].hope = 1; localStorage.setItem(key, JSON.stringify(pcs)) })
  const before = await read(page)
  await roll(dice)
  await expect(dice.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(before)
  await dice.getByLabel('Chiudi', { exact: true }).click()
  const freshDice = await seed(page); await choose(freshDice); await roll(freshDice)
  const dialog = await damage(page, freshDice)
  await page.evaluate(() => { const key = 'daggerheart-gm-helper:combat', combat = JSON.parse(localStorage.getItem(key)!); combat.adversaries[1].notes = 'Nota concorrente originale'; localStorage.setItem(key, JSON.stringify(combat)) })
  const changed = await read(page)
  await apply(dialog)
  await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(changed)
})

test('Undo ripristina danni e ricevuta insieme; informazioni GM assenti dallo schermo giocatori', async ({ page, context }) => {
  await page.clock.install()
  const dice = await seed(page); await choose(dice); await roll(dice)
  const dialog = await damage(page, dice), before = await read(page)
  // La risoluzione del danno è un clic distinto dal tiro, oltre la finestra di raggruppamento Undo.
  await page.clock.fastForward(1100)
  await apply(dialog); await dialog.getByLabel('Chiudi', { exact: true }).click()
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).combat).toEqual(before.combat)
  expect((await read(page)).pcs).toEqual(before.pcs)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('PRIVATO: nota originale Circondato')
  await expect(players.getByRole('button', { name: 'Circondato · applica danni aggiuntivi…', exact: true })).toHaveCount(0)
})

test('un bonus riservato all’originario mantiene i danni aggiuntivi assistiti al tavolo', async ({ page }) => {
  const dice = await seed(page, { reprisal: true }), before = await read(page)
  await choose(dice); await roll(dice)
  await dice.getByRole('button', { name: /^Tira danni/ }).click()
  await expect(dice.getByRole('status').filter({ hasText: 'bonus del singolo bersaglio' })).toBeVisible()
  await expect(dice.getByRole('button', { name: 'Circondato · applica danni aggiuntivi…', exact: true })).toHaveCount(0)
  expect((await read(page)).combat).toEqual(before.combat)
})

test('Colpo del Lottatore: selezione prima del tiro e danno dello stesso attacco', async ({ page }) => {
  const dice = await seed(page, { unarmed: true }); await choose(dice); await roll(dice)
  const dialog = await damage(page, dice)
  await apply(dialog)
  const after = await read(page)
  expect(after.combat.adversaries[0].hpMarked).toBe(1)
  expect(after.combat.adversaries[1].hpMarked).toBeGreaterThan(1)
  expect(after.combat.adversaries[2].hpMarked).toBe(1)
  expect(after.pcs[0].hope).toBe(3)
})

test('una modifica salvata prima dei dadi danno non viene sovrascritta', async ({ page }) => {
  const dice = await seed(page); await choose(dice); await roll(dice)
  await page.evaluate(() => { const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!); pcs[0].hpMarked = 2; localStorage.setItem(key, JSON.stringify(pcs)) })
  const before = await read(page)
  await dice.getByRole('button', { name: /^Tira danni/ }).click()
  await expect(dice.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(before)
  await expect(dice.getByRole('button', { name: 'Circondato · applica danni aggiuntivi…', exact: true })).toHaveCount(0)
})

test('Scuola della Guerra: il bonus condizionale su Paura non viene copiato dal bersaglio mancato', async ({ page }) => {
  const dice = await seed(page, { war: true }), before = await read(page)
  await choose(dice); await roll(dice, '2', '8')
  await dice.getByRole('button', { name: /^Tira danni/ }).click()
  await expect(dice.getByRole('status').filter({ hasText: 'bonus del singolo bersaglio' })).toBeVisible()
  await expect(dice.getByRole('button', { name: 'Circondato · applica danni aggiuntivi…', exact: true })).toHaveCount(0)
  expect((await read(page)).combat).toEqual(before.combat)
})
