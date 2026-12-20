import { expect, test, type Locator, type Page } from '@playwright/test'

const label = 'Occhio per Occhio · 1 Stress · una volta per riposo'
const owner = 'Juggernaut inventato'
const useId = 'hf:juggernaut-eye-for-eye'
async function seed(page: Page, options: { stress?: number; hp?: number; enemyHp?: number; spent?: boolean; chained?: boolean; stage?: string; secondaryClass?: boolean; wolf?: boolean } = {}) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((options) => {
    const key = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const armor = { id: 'armor', name: 'Armatura inventata', source: 'custom', tier: 1, baseScore: 3, baseMajor: 4, baseSevere: 9, feature: '' }
    const pc = { ...base, id: 'p', name: 'Juggernaut inventato', classId: options.secondaryClass ? 'wizard' : 'brawler', subclass: options.secondaryClass ? '' : 'Juggernaut', subclassStage: options.stage ?? 'specialization', coreRules: 'manual', level: 5, hpMax: 6, hpMarked: options.hp ?? 1, stressMax: 6, stressMarked: options.stress ?? 1, hope: 4, armor, armorMarked: 0, dead: false, unconscious: false, beastform: null, companion: null, effects: [], classState: {}, domainCards: [], hf: options.wolf ? { transformation: 'werewolf', wolfForm: true } : {}, multiclass: options.secondaryClass ? { classId: 'brawler', subclass: 'Juggernaut', spellcastTrait: '' } : undefined, resources: [{ id: 'independent', name: 'Risorsa originale', source: 'GM', current: 1, max: 3, refresh: 'manual' }, ...(options.spent ? [{ id: 'hf:juggernaut-eye-for-eye', name: 'Occhio per Occhio', source: 'Hope & Fear', current: 0, max: 1, refresh: 'rest' }] : [])] }
    const outside = { ...pc, id: 'q', name: 'Assente inventato', classId: 'wizard', subclass: '', hope: 2, hf: {}, resources: [{ id: 'other', name: 'Altra risorsa', source: 'GM', current: 0, max: 1, refresh: 'rest' }] }
    const template = { id: 'enemy', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', activationLimit: 3, difficulty: 12, major: 5, severe: 10, hp: 6, stress: 6, atk: 0, damage: '20', damageType: 'phy', range: 'Melee', description: 'Descrizione originale inventata.', motives: '', attackName: 'Colpo inventato', experiences: [], features: [] }
    const enemies = ['a', 'b'].map((id) => ({ id, label: `Nemico ${id}`, template, hpMarked: id === 'a' ? options.enemyHp ?? 1 : 1, stressMarked: 2, tokens: 3, acted: false, defeated: false, conditions: [], notes: 'PRIVATO: nota originale Occhio per Occhio', marks: options.chained && id === 'a' ? [{ kind: 'chained' }] : [] }))
    const campaign = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    campaign.notes = 'PRIVATO: nota originale Occhio per Occhio'
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Prova originale', status: 'active', pcIds: ['p'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${key}pcs`, JSON.stringify([pc, outside]))
    localStorage.setItem(`${key}campaign`, JSON.stringify(campaign))
    localStorage.setItem(`${key}combat`, JSON.stringify({ id: 'combat', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: enemies }))
    localStorage.setItem(`${key}fear`, '4'); localStorage.setItem(`${key}lastRoll`, 'null'); localStorage.setItem(`${key}log`, '[]')
  }, options)
  await page.goto('/#/sessione'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => {
  const key = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${key}pcs`)!), combat: JSON.parse(localStorage.getItem(`${key}combat`)!), fear: Number(localStorage.getItem(`${key}fear`)), lastRoll: JSON.parse(localStorage.getItem(`${key}lastRoll`)!), log: JSON.parse(localStorage.getItem(`${key}log`)!) }
})
async function open(page: Page, armor = false) {
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: owner, exact: true }) })
  await card.getByRole('button', { name: 'Subisce danni', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: `Danni a ${owner}`, exact: true })
  await dialog.getByRole('spinbutton', { name: 'Danno', exact: true }).fill('20')
  await dialog.getByRole('checkbox', { name: /^Segna una Casella Armatura/ }).setChecked(armor)
  await dialog.getByText('Protezioni e risposte al danno · core e Hope & Fear', { exact: true }).click()
  return dialog
}
async function choose(dialog: Locator) {
  await dialog.getByRole('combobox', { name: 'Attaccante · per risposte elementali', exact: true }).selectOption('a')
  await dialog.getByRole('checkbox', { name: 'L’attaccante è in Mischia con il destinatario effettivo', exact: true }).check()
  await dialog.getByRole('checkbox', { name: label, exact: true }).check()
  await dialog.getByRole('checkbox', { name: 'Confermo portate e presupposti narrativi delle protezioni', exact: true }).check()
}

test('danno non da attacco: 1 Stress e uso per riposo impongono solo i PF effettivi alla fonte, senza tiro o premi', async ({ page }, info) => {
  await seed(page)
  const before = await read(page), dialog = await open(page)
  await choose(dialog)
  expect(await read(page)).toEqual(before)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    const section = dialog.getByRole('group', { name: 'Occhio per Occhio · Juggernaut', exact: true })
    await section.scrollIntoViewIfNeeded()
    await dialog.screenshot({ path: info.outputPath(`occhio-per-occhio-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 4, stressMarked: 2, hope: 4 })
  expect(after.pcs[0].resources.find((r: { id: string }) => r.id === useId)).toMatchObject({ max: 1, current: 0, refresh: 'rest' })
  expect(after.pcs[0].resources[0]).toEqual(before.pcs[0].resources[0])
  expect(after.combat.adversaries[0]).toEqual({ ...before.combat.adversaries[0], hpMarked: 4 })
  expect(after.combat.adversaries[1]).toEqual(before.combat.adversaries[1])
  expect(after.pcs[1]).toEqual(before.pcs[1]); expect(after.fear).toBe(4); expect(after.lastRoll).toBeNull()
  expect(after.log.filter((entry: { kind: string }) => entry.kind === 'roll')).toHaveLength(0)
  await page.reload(); expect(await read(page)).toEqual(after)
  const next = await open(page)
  await expect(next.getByRole('checkbox', { name: label, exact: true })).toBeDisabled()
})

test('annullare conserva tutto e cambiare fonte azzera scelta e conferme', async ({ page }) => {
  await seed(page)
  const before = await read(page), dialog = await open(page)
  await choose(dialog)
  await dialog.getByRole('combobox', { name: 'Attaccante · per risposte elementali', exact: true }).selectOption('b')
  await expect(dialog.getByRole('checkbox', { name: label, exact: true })).not.toBeChecked()
  await expect(dialog.getByRole('checkbox', { name: 'L’attaccante è in Mischia con il destinatario effettivo', exact: true })).not.toBeChecked()
  await expect(dialog.getByRole('checkbox', { name: 'Confermo portate e presupposti narrativi delle protezioni', exact: true })).not.toBeChecked()
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await read(page)).toEqual(before)
})

test('Stress pieno blocca tutta la proposta; deselezionare la risposta consente il danno ordinario', async ({ page }) => {
  await seed(page, { stress: 6 })
  const before = await read(page), dialog = await open(page)
  await choose(dialog); await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Stress')
  expect(await read(page)).toEqual(before)
  await dialog.getByRole('checkbox', { name: label, exact: true }).uncheck()
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 4, stressMarked: 6 })
  expect(after.combat.adversaries).toEqual(before.combat.adversaries)
  expect(after.pcs[0].resources).toEqual(before.pcs[0].resources)
})

test('l’ultimo PF restituisce solo un PF e può sconfiggere l’avversario', async ({ page }) => {
  await seed(page, { hp: 5, enemyHp: 5 })
  const dialog = await open(page); await choose(dialog)
  await expect(dialog).toContainText('1 PF realmente persi')
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 6, stressMarked: 2 })
  expect(after.combat.adversaries[0]).toMatchObject({ hpMarked: 6, defeated: true })
})

test('Armatura e Incatenato riducono i PF da restituire, conservando la causa e gli altri segni', async ({ page }) => {
  await seed(page, { chained: true })
  const before = await read(page), dialog = await open(page, true)
  await dialog.getByRole('checkbox', { name: 'Il danno proviene da un attacco riuscito', exact: true }).check()
  await choose(dialog); await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 2, armorMarked: 1, stressMarked: 2 })
  expect(after.combat.adversaries[0]).toEqual({ ...before.combat.adversaries[0], hpMarked: 2 })
})

for (const kind of ['breve', 'lungo'] as const) test(`il riposo ${kind} rinnova l’uso senza cambiare risorse manuali o PG assenti`, async ({ page }) => {
  await seed(page, { spent: true })
  const before = await read(page)
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await dialog.getByRole('button', { name: kind === 'breve' ? 'Riposo breve (~1 ora)' : 'Riposo lungo (alcune ore)', exact: true }).click()
  for (const move of ['Prima', 'Seconda']) await dialog.getByLabel(`${move} mossa di ${owner}`, { exact: true }).selectOption('none')
  await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0].resources.find((r: { id: string }) => r.id === useId).current).toBe(1)
  expect(after.pcs[0].resources[0]).toEqual(before.pcs[0].resources[0]); expect(after.pcs[1]).toEqual(before.pcs[1])
})

test('fonte, Mischia e conferma sono obbligatori; Base e multiclasse non ottengono il privilegio dal livello', async ({ page }) => {
  await seed(page)
  const before = await read(page), dialog = await open(page)
  await dialog.getByRole('checkbox', { name: label, exact: true }).check()
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Conferma')
  await dialog.getByRole('checkbox', { name: 'Confermo portate e presupposti narrativi delle protezioni', exact: true }).check()
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Mischia')
  expect(await read(page)).toEqual(before)
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  for (const options of [{ stage: 'foundation' }, { secondaryClass: true }]) {
    await seed(page, options)
    const next = await open(page)
    await expect(next.getByRole('checkbox', { name: label, exact: true })).toHaveCount(0)
    await next.getByRole('button', { name: 'Annulla', exact: true }).click()
  }
})

test('un salvataggio concorrente dei PG o dello scontro blocca danno, costo e uso senza sovrascrivere dati', async ({ page }) => {
  for (const field of ['pcs', 'combat'] as const) {
    await seed(page)
    const dialog = await open(page); await choose(dialog)
    await page.evaluate((field) => {
      const key = `daggerheart-gm-helper:${field}`, saved = JSON.parse(localStorage.getItem(key)!)
      if (field === 'pcs') saved[0].hope = 2
      else saved.adversaries[1].notes = 'Nota concorrente originale'
      localStorage.setItem(key, JSON.stringify(saved))
    }, field)
    const before = await read(page)
    await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
    await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
    expect(await read(page)).toEqual(before)
    await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  }
})

test('il costo finale del Lupo non tira nell’anteprima e risolve una sola Furia alla conferma', async ({ page }) => {
  await seed(page, { wolf: true, stress: 5 })
  const before = await read(page), dialog = await open(page); await choose(dialog)
  expect(await read(page)).toEqual(before)
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ stressMarked: 6, hf: { wolfForm: false } })
  expect(after.log.filter((entry: { text: string }) => entry.text.includes('Furia Ululante'))).toHaveLength(1)
})

test('il danno dal dialogo dell’attacco conserva la fonte e non applica due volte Occhio per Occhio', async ({ page }) => {
  await seed(page); await page.goto('/#/scontro')
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Nemico a', exact: true }) })
  await card.getByRole('button', { name: 'Attacca', exact: true }).click()
  const attack = page.getByRole('dialog', { name: 'Nemico a attacca', exact: true })
  await attack.getByRole('combobox', { name: 'Bersaglio', exact: true }).selectOption('p')
  await attack.getByRole('checkbox', { name: 'Dado attacco tirato al tavolo', exact: true }).check()
  await attack.getByLabel('Dado attacco', { exact: true }).fill('18')
  await attack.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await attack.getByRole('button', { name: 'Tira danni 20', exact: true }).click()
  await attack.getByRole('button', { name: `Applica a ${owner}`, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: `Danni a ${owner}`, exact: true })
  await dialog.getByRole('checkbox', { name: /^Segna una Casella Armatura/ }).uncheck()
  await dialog.getByText('Protezioni e risposte al danno · core e Hope & Fear', { exact: true }).click()
  await choose(dialog); await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(attack.getByRole('button', { name: `Applicato a ${owner}`, exact: true })).toBeDisabled()
  const after = await read(page)
  expect(after.combat.adversaries[0].hpMarked).toBe(4)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 4, stressMarked: 2 })
})

test('Undo ripristina insieme PF, Stress, uso e ricevuta; lo schermo giocatori conserva la riservatezza', async ({ page, context }) => {
  await seed(page)
  const before = await read(page), dialog = await open(page); await choose(dialog)
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).pcs).toEqual(before.pcs)
  expect((await read(page)).combat).toEqual(before.combat)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('PRIVATO: nota originale Occhio per Occhio')
  await expect(players.getByRole('checkbox', { name: label, exact: true })).toHaveCount(0)
})
