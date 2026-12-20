import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, patch: Record<string, unknown> = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((patch) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const actor = { ...base, id: 'a', name: 'Eroe inventato', classId: 'rogue', subclass: 'Ombra Notturna', subclassStage: 'mastery', community: 'Affrancata', hope: 2, classState: { vanished: true, cloaked: true }, notes: 'GM_ONLY eroe', ...patch }
    const source = { ...base, id: 'b', name: 'Alleato inventato', ancestry: 'Aetheris', community: 'Privilegiata', hope: 2, notes: 'GM_ONLY fonte' }
    const absent = { ...base, id: 'absent', name: 'Assente inventato', ancestry: 'Aetheris', hope: 5, notes: 'GM_ONLY assente' }
    localStorage.setItem(`${k}pcs`, JSON.stringify([actor, source, absent]))
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Prova originale', status: 'active', pcIds: ['a', 'b'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${k}campaign`, JSON.stringify(campaign)); localStorage.setItem(`${k}fear`, '4')
  }, patch)
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await dice.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await dice.getByText('Se il tiro è con Paura · privilegi HF', { exact: true }).click()
  return dice
}
const state = (page: Page) => page.evaluate(() => {
  const k = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), fear: JSON.parse(localStorage.getItem(`${k}fear`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!), last: JSON.parse(localStorage.getItem(`${k}lastRoll`)!) }
})
async function values(dice: ReturnType<Page['getByRole']>, hope = '1', fear = '8') {
  await dice.getByLabel('Difficoltà', { exact: true }).fill('30')
  await dice.getByLabel('Dado Speranza', { exact: true }).fill(hope)
  await dice.getByLabel('Dado Paura', { exact: true }).fill(fear)
}

test('Senza Vincoli: conferma, fallimento con Speranza, un evento e Svanire conservato', async ({ page, context }, info) => {
  const dice = await seed(page)
  const choice = dice.getByRole('combobox', { name: 'Conversione condizionale Paura in Speranza', exact: true })
  await expect(choice).toHaveValue('')
  await choice.selectOption('freed:a'); await values(dice)
  const before = await state(page)
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(dice.getByRole('alert')).toContainText('Conferma il privilegio')
  expect(await state(page)).toEqual(before)
  await dice.getByLabel('Confermo il privilegio e, per Aura Benedetta, l’alleato Ravvicinato', { exact: true }).check()
  await expect(dice.getByRole('alert')).toHaveCount(0)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await choice.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`conversione-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
    const box = await choice.boundingBox(); expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width)
  }
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(dice.getByRole('status')).toContainText('Fallimento con Speranza')
  const out = await state(page)
  expect(out.pcs[0]).toMatchObject({ hope: 3, classState: { vanished: true, cloaked: true }, resources: [{ id: 'hf:freeborne-hope', current: 0 }] })
  expect(out.fear).toBe(4); expect(out.log.filter((e: { data?: { roll?: unknown } }) => e.data?.roll)).toHaveLength(1)
  expect(out.last).toMatchObject({ hope: 1, fear: 8, kind: 'hope' })
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('GM_ONLY')
  await expect(players.locator('body')).not.toContainText('Senza Vincoli')
  await page.reload(); expect((await state(page)).pcs[0].resources[0].current).toBe(0)
})

test('Aura: Speranza naturale non consuma; Paura converte prima del premio Sterminatore', async ({ page }) => {
  const dice = await seed(page, { classId: 'warrior', subclass: 'Chiamata dello Sterminatore', community: 'Privilegiata', classState: {}, proficiency: 2 })
  const choice = dice.getByRole('combobox', { name: 'Conversione condizionale Paura in Speranza', exact: true })
  await expect(choice.locator('option')).not.toContainText(['Assente inventato'])
  const absent = (await state(page)).pcs[2]
  await choice.selectOption('blessed:b')
  await dice.getByLabel('Confermo il privilegio e, per Aura Benedetta, l’alleato Ravvicinato', { exact: true }).check()
  await values(dice, '11', '1'); await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  expect((await state(page)).pcs[1].resources).toBeUndefined()
  await expect(choice).toHaveValue('')
  await choice.selectOption('blessed:b')
  await dice.getByLabel('Confermo il privilegio e, per Aura Benedetta, l’alleato Ravvicinato', { exact: true }).check()
  await dice.getByText('Tattiche di classe · bersaglio e dadi', { exact: true }).click()
  await dice.getByLabel('Con Speranza, conserva un d6 invece della Speranza (limite 2)', { exact: true }).check()
  await values(dice); await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  const out = await state(page)
  expect(out.pcs[0]).toMatchObject({ hope: 3, classState: { slayerDice: 1 } })
  expect(out.pcs[1]).toMatchObject({ hope: 2, resources: [{ id: 'hf:blessed-aura', current: 0, refresh: 'longRest' }] })
  expect(out.pcs[2]).toEqual(absent); expect(out.fear).toBe(4)
  expect(out.log.filter((e: { data?: { roll?: unknown } }) => e.data?.roll)).toHaveLength(2)
  await expect(dice.getByText('Se il tiro è con Paura · privilegi HF', { exact: true })).toHaveCount(0)
})

test('conversione: salvataggio cambiato in un’altra finestra blocca prima del tiro', async ({ page, context }) => {
  const dice = await seed(page)
  await dice.getByRole('combobox', { name: 'Conversione condizionale Paura in Speranza', exact: true }).selectOption('blessed:b')
  await dice.getByLabel('Confermo il privilegio e, per Aura Benedetta, l’alleato Ravvicinato', { exact: true }).check()
  await values(dice)
  const other = await context.newPage(); await other.goto('/#/sessione')
  await other.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[1].hope = 5; localStorage.setItem(k, JSON.stringify(pcs)) })
  await other.close(); const before = await state(page)
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(dice.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await state(page)).toEqual(before)
  await expect(dice.getByRole('status')).toHaveCount(0)
})

test('reazione convertita: uso consumato senza Speranza, Paura o Stress del Lupo', async ({ page }) => {
  const dice = await seed(page, { hf: { transformation: 'werewolf', wolfForm: true } })
  await dice.getByRole('combobox', { name: 'Conversione condizionale Paura in Speranza', exact: true }).selectOption('freed:a')
  await dice.getByLabel('Confermo il privilegio e, per Aura Benedetta, l’alleato Ravvicinato', { exact: true }).check()
  await dice.getByLabel('Tiro di reazione', { exact: true }).check()
  await values(dice); await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  const out = await state(page)
  expect(out.pcs[0]).toMatchObject({ hope: 2, stressMarked: 0, hf: { wolfForm: true }, resources: [{ id: 'hf:freeborne-hope', current: 0 }] })
  expect(out.fear).toBe(4); expect(out.last).toMatchObject({ kind: 'hope', reaction: true })
  expect(out.log.filter((e: { data?: { roll?: unknown } }) => e.data?.roll)).toHaveLength(1)
})
