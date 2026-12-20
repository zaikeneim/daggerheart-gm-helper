import { expect, test, type Locator, type Page } from '@playwright/test'

const chooseTerror = 'Questo Tiro Incantesimo è Terrorizzare'
const near = 'Confermo che il bersaglio di Terrorizzare sia entro Ravvicinata'
const consent = 'Confermo Terrorizzare sul bersaglio fissato ed effetti non ancora applicati'
const successConsent = 'Confermo che Terrorizzare senza Difficoltà sia riuscito'
const resolve = 'Terrorizzare · risolvi effetto…'
const apply = 'Applica Stress e conseguenze di Terrorizzare'
const binding = 'Automatismi verificati · Terrorizzare'
const tableStress = 'Stress tirato al tavolo (d4)'
const stressValue = 'Risultato Stress di Terrorizzare (d4)'
const push = 'Allontana il bersaglio di una categoria di distanza'
const usedPrefix = 'dread:terrify:used:'
const targetEffect = 'dread:terrify:source:p:terror-owned'

async function seed(page: Page, options: { enabled?: boolean; fullStress?: boolean; courage?: boolean } = {}) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ enabled, fullStress, courage }) => {
    const key = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const card = { id: 'terror-owned', card: { id: 'import-invented-terror', name: 'Terrorizzare', domain: 'Dread', level: 3, type: 'Spell', recallCost: 1, source: 'import', text: 'Descrizione originale inventata' }, inLoadout: true, exhausted: false, tokens: 2, ...(enabled ? { mechanic: 'dread-terrify' } : {}) }
    const pc = {
      ...base, id: 'p', name: 'Incantatore inventato', classId: 'wizard', subclass: '', coreRules: 'manual', level: 3, spellcastTrait: 'knowledge', traits: { ...base.traits, knowledge: 2 },
      hope: 3, hpMarked: 1, hpMax: 6, stressMarked: 1, stressMax: 6, hf: {}, classState: {}, domainCards: [card],
      primaryWeapon: { id: 'w', name: 'Arma magica inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Knowledge', range: 'Far', damage: 'd6+2', damageType: 'mag', burden: 1, feature: '' }, secondaryWeapon: null,
      ...(courage ? { classId: 'warrior', subclass: 'Chiamata del Coraggio', level: 5, multiclass: { classId: 'warlock', subclass: "Patto dell'Ira", spellcastTrait: 'knowledge' } } : {}),
    }
    localStorage.setItem(`${key}pcs`, JSON.stringify([pc, { ...base, id: 'out', name: 'Assente inventato', hope: 6 }]))
    const campaign = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Prova originale', status: 'active', pcIds: ['p'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${key}campaign`, JSON.stringify(campaign))
    const template = { id: 't', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 5, major: 5, severe: 10, hp: 5, stress: 6, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: 'Descrizione inventata', motives: '', attackName: 'Attacco inventato', experiences: [], features: [] }
    localStorage.setItem(`${key}combat`, JSON.stringify({ id: 'c', name: 'Prova originale', startedAt: 0, environment: null, adversaries: ['a', 'b'].map((id) => ({ id, label: `Bersaglio ${id}`, template, hpMarked: id === 'a' && fullStress ? 4 : 1, stressMarked: id === 'a' ? fullStress ? 6 : 1 : 0, defeated: false, acted: false, tokens: 0, conditions: id === 'a' ? ['vulnerable'] : [], effects: id === 'a' ? [{ id: 'independent', name: 'Altra fonte inventata', source: 'GM', conditions: ['restrained'] }] : [], notes: 'Nota originale inventata' })) }))
    localStorage.setItem(`${key}fear`, '4')
    localStorage.setItem(`${key}log`, '[]')
    localStorage.setItem(`${key}lastRoll`, 'null')
  }, { enabled: options.enabled ?? true, fullStress: options.fullStress ?? false, courage: options.courage ?? false })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await dice.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p')
  await dice.getByRole('checkbox', { name: /^Tiro da incantatore/ }).check()
  await dice.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  return dice
}

const read = (page: Page) => page.evaluate(() => {
  const key = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${key}pcs`)!), combat: JSON.parse(localStorage.getItem(`${key}combat`)!), fear: Number(localStorage.getItem(`${key}fear`)), log: JSON.parse(localStorage.getItem(`${key}log`)!), lastRoll: JSON.parse(localStorage.getItem(`${key}lastRoll`)!) }
})
type Saved = Awaited<ReturnType<typeof read>>
const rolls = (saved: Saved) => saved.log.filter((entry: { kind: string }) => entry.kind === 'roll')
const markers = (saved: Saved) => (saved.pcs[0].effects ?? []).filter((effect: { id: string }) => effect.id.startsWith(usedPrefix))
function unchangedRewards(after: Saved, before: Saved) {
  expect({ ...after.pcs[0], effects: undefined }).toEqual({ ...before.pcs[0], effects: undefined })
  expect(after.pcs[1]).toEqual(before.pcs[1])
  expect(after.fear).toBe(before.fear)
  expect(after.lastRoll).toEqual({ ...before.lastRoll, label: after.lastRoll.label })
  expect(rolls(after)).toEqual(rolls(before))
}
async function prepare(dice: Locator, targetId = 'a') {
  await dice.getByLabel(chooseTerror, { exact: true }).check()
  await dice.getByRole('combobox', { name: 'Bersaglio di Terrorizzare', exact: true }).selectOption(targetId)
  await dice.getByLabel(near, { exact: true }).check()
}
async function register(dice: Locator, options: { difficulty?: string; hopeDie?: string; fearDie?: string } = {}) {
  await dice.getByLabel('Difficoltà', { exact: true }).fill(options.difficulty ?? '5')
  await dice.getByLabel('Dado Speranza', { exact: true }).fill(options.hopeDie ?? '11')
  await dice.getByLabel('Dado Paura', { exact: true }).fill(options.fearDie ?? '2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
}
async function open(page: Page) {
  await page.getByRole('button', { name: resolve, exact: true }).click()
  return page.getByRole('dialog', { name: 'Terrorizzare · conseguenza', exact: true })
}
async function setStress(dialog: Locator, value: string) {
  await dialog.getByLabel(tableStress, { exact: true }).check()
  await dialog.getByLabel(stressValue, { exact: true }).fill(value)
}

test('scelta e Ravvicinata prima del tiro; successo con Speranza, d4 al tavolo e spinta facoltativa una volta', async ({ page }, info) => {
  const dice = await seed(page)
  await dice.getByLabel('Danni dell’incantesimo', { exact: true }).fill('2d8+3')
  await dice.getByLabel(chooseTerror, { exact: true }).check()
  await expect(dice.getByLabel('Danni dell’incantesimo', { exact: true })).toHaveValue('')
  await expect(dice.getByLabel('Danni dell’incantesimo', { exact: true })).toBeDisabled()
  await expect(dice.getByRole('checkbox', { name: /visibile/i })).toHaveCount(0)
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('11')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  const record = dice.getByRole('button', { name: 'Registra il tiro', exact: true })
  await expect(record).toBeDisabled()
  await dice.getByRole('combobox', { name: 'Bersaglio di Terrorizzare', exact: true }).selectOption('a')
  await expect(record).toBeDisabled()
  await dice.getByLabel(near, { exact: true }).check()
  await expect(record).toBeEnabled(); await record.click()
  await expect(dice.getByRole('button', { name: /^Tira danni/ })).toHaveCount(0)
  const before = await read(page)
  expect(before.pcs[0].hope).toBe(4); expect(before.fear).toBe(4)
  let dialog = await open(page)
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await read(page)).toEqual(before)
  dialog = await open(page)
  const confirm = dialog.getByRole('button', { name: apply, exact: true })
  await expect(confirm).toBeDisabled()
  await setStress(dialog, '2')
  await expect(dialog.getByLabel(push, { exact: true })).not.toBeChecked()
  await dialog.getByLabel(push, { exact: true }).check()
  await dialog.getByLabel(consent, { exact: true }).check()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dialog.screenshot({ path: info.outputPath(`terrorizzare-${width}.png`) })
    const bounds = await dialog.boundingBox()
    expect(bounds).not.toBeNull(); expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await confirm.click()
  await expect(dialog.getByRole('status')).toContainText('Bersaglio a')
  await expect(dialog).toContainText(/categoria/)
  const after = await read(page)
  expect(after.combat.adversaries[0]).toEqual({ ...before.combat.adversaries[0], stressMarked: 3 })
  expect(after.combat.adversaries[1]).toEqual(before.combat.adversaries[1])
  expect(markers(after)).toMatchObject([{ cardId: 'terror-owned', expires: 'action' }])
  expect(after.combat.adversaries[0].effects.some((effect: { id: string }) => effect.id === targetEffect)).toBe(false)
  expect(after.lastRoll.label).toBe('Successo con Speranza')
  unchangedRewards(after, before)
  await expect(dialog.getByRole('button', { name: apply, exact: true })).toHaveCount(0)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  expect(await read(page)).toEqual(after)
})

test('successo con Paura aggiunge una causa distinta di Vulnerabile e il d4 pieno trabocca in un solo PF', async ({ page }) => {
  const dice = await seed(page, { fullStress: true })
  await prepare(dice); await register(dice, { hopeDie: '2', fearDie: '10' })
  const before = await read(page), dialog = await open(page)
  await setStress(dialog, '4')
  await dialog.getByLabel(consent, { exact: true }).check()
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  const after = await read(page), target = after.combat.adversaries[0]
  expect(target).toMatchObject({ stressMarked: 6, hpMarked: 5, defeated: true, conditions: ['vulnerable'] })
  expect(target.effects).toContainEqual(before.combat.adversaries[0].effects[0])
  expect(target.effects.filter((effect: { id: string }) => effect.id === targetEffect)).toEqual([{ id: targetEffect, name: 'Terrorizzare · Vulnerabile temporaneo', source: expect.any(String), conditions: ['vulnerable'] }])
  expect(target.effects.find((effect: { id: string }) => effect.id === targetEffect)).not.toHaveProperty('expires')
  expect(after.combat.adversaries[1]).toEqual(before.combat.adversaries[1])
  expect(after.lastRoll.label).toBe('Successo con Paura')
  expect(after.fear).toBe(5); unchangedRewards(after, before)
  await expect(dialog).toContainText('1 PF da traboccamento')
})

test('il critico non massimizza lo Stress: conserva il singolo d4 dichiarato', async ({ page }) => {
  const dice = await seed(page)
  await prepare(dice); await register(dice, { difficulty: '40', hopeDie: '8', fearDie: '8' })
  await expect(dice.getByText('Successo critico', { exact: true })).toBeVisible()
  const before = await read(page), dialog = await open(page)
  expect(before.pcs[0]).toMatchObject({ hope: 4, stressMarked: 0 })
  await setStress(dialog, '1')
  await dialog.getByLabel(consent, { exact: true }).check()
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  const after = await read(page)
  expect(after.combat.adversaries[0]).toEqual({ ...before.combat.adversaries[0], stressMarked: 2 })
  expect(after.lastRoll.label).toBe('Successo critico')
  unchangedRewards(after, before)
})

test('Incantesimo generico e arma magica non consentono un Terrorizzare retroattivo', async ({ page }) => {
  const dice = await seed(page), initial = await read(page)
  await register(dice)
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  await prepare(dice)
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await expect(dice.getByLabel(chooseTerror, { exact: true })).toHaveCount(0)
  await register(dice)
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  expect((await read(page)).combat).toEqual(initial.combat)
})

test('reazione, anteprima e fallimento non applicano le conseguenze dedicate', async ({ page }) => {
  const dice = await seed(page), initial = await read(page)
  await prepare(dice)
  await dice.getByLabel('Tiro di reazione', { exact: true }).check()
  await expect(dice.getByLabel(chooseTerror, { exact: true })).toBeDisabled()
  await register(dice)
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  await dice.getByLabel('Tiro di reazione', { exact: true }).uncheck()
  await dice.getByLabel('Applica Speranza/Paura', { exact: true }).uncheck()
  await expect(dice.getByLabel(chooseTerror, { exact: true })).toBeDisabled()
  const before = await read(page)
  await register(dice)
  const preview = await read(page)
  expect(preview.pcs).toEqual(before.pcs); expect(preview.fear).toBe(before.fear)
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  await dice.getByLabel('Applica Speranza/Paura', { exact: true }).check()
  await prepare(dice); await register(dice, { difficulty: '40', hopeDie: '2', fearDie: '10' })
  await expect(dice.getByText('Fallimento con Paura', { exact: true })).toBeVisible()
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  const failed = await read(page)
  expect(failed.combat).toEqual(initial.combat); expect(markers(failed)).toHaveLength(0)
})

test('bersaglio fissato al tiro e marker limitato all’ultimo risultato su lanci successivi', async ({ page }) => {
  const dice = await seed(page)
  await prepare(dice, 'a'); await register(dice)
  await prepare(dice, 'b')
  const before = await read(page), firstDialog = await open(page)
  await expect(firstDialog).toContainText('Bersaglio fissato al tiro: Bersaglio a')
  await expect(firstDialog.getByRole('combobox')).toHaveCount(0)
  await setStress(firstDialog, '1')
  await firstDialog.getByLabel(consent, { exact: true }).check()
  await firstDialog.getByRole('button', { name: apply, exact: true }).click()
  const first = await read(page)
  expect(first.combat.adversaries[0].stressMarked).toBe(2)
  expect(first.combat.adversaries[1]).toEqual(before.combat.adversaries[1])
  expect(markers(first)).toHaveLength(1); unchangedRewards(first, before)
  await firstDialog.getByLabel('Chiudi', { exact: true }).click()
  await prepare(dice, 'b'); await register(dice)
  const secondBefore = await read(page), secondDialog = await open(page)
  await setStress(secondDialog, '2')
  await secondDialog.getByLabel(consent, { exact: true }).check()
  await secondDialog.getByRole('button', { name: apply, exact: true }).click()
  const second = await read(page)
  expect(second.combat.adversaries[0]).toEqual(first.combat.adversaries[0])
  expect(second.combat.adversaries[1].stressMarked).toBe(2)
  expect(markers(second)).toHaveLength(1)
  expect(markers(second)[0].id).not.toBe(markers(first)[0].id)
  unchangedRewards(second, secondBefore)
})

test('la carta rimossa dal salvataggio blocca il dialogo senza consumare il risultato', async ({ page }) => {
  const dice = await seed(page)
  await prepare(dice); await register(dice)
  const dialog = await open(page)
  await setStress(dialog, '2')
  await dialog.getByLabel(consent, { exact: true }).check()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[0].domainCards = []
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  const before = await read(page)
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(before); expect(markers(before)).toHaveLength(0)
  await page.reload()
  expect((await read(page)).pcs[0].domainCards).toEqual([])
})

test('una modifica concorrente della Paura non viene sovrascritta e non applica Stress', async ({ page }) => {
  const dice = await seed(page)
  await prepare(dice); await register(dice)
  const dialog = await open(page)
  await setStress(dialog, '2')
  await dialog.getByLabel(consent, { exact: true }).check()
  await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:fear', '1'))
  const before = await read(page)
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(before)
  expect(before.fear).toBe(1); expect(markers(before)).toHaveLength(0)
})

test('successo ignoto richiede conferma, revoca Coraggio e aggiorna lo schermo senza nuovi premi', async ({ page }) => {
  const dice = await seed(page, { courage: true })
  await prepare(dice); await register(dice, { difficulty: '', hopeDie: '2', fearDie: '10' })
  const before = await read(page)
  expect(before.lastRoll.label).toBe('con Paura'); expect(before.pcs[0].hope).toBe(3)
  const courage = 'Conferma fallimento con Paura: Coraggio +1 Speranza'
  await dice.getByRole('button', { name: courage, exact: true }).click()
  const claimed = await read(page)
  expect(claimed.pcs[0].hope).toBe(4)
  const dialog = await open(page), confirm = dialog.getByRole('button', { name: apply, exact: true })
  await setStress(dialog, '1')
  await dialog.getByLabel(consent, { exact: true }).check()
  await expect(confirm).toBeDisabled(); expect(await read(page)).toEqual(claimed)
  await dialog.getByLabel(successConsent, { exact: true }).check()
  await expect(confirm).toBeEnabled(); await confirm.click()
  const after = await read(page)
  expect(after.pcs[0].hope).toBe(3)
  expect({ ...after.pcs[0], hope: undefined, effects: undefined }).toEqual({ ...claimed.pcs[0], hope: undefined, effects: undefined })
  expect(after.pcs[1]).toEqual(before.pcs[1]); expect(after.fear).toBe(before.fear)
  expect(after.lastRoll).toEqual({ ...before.lastRoll, label: 'Successo con Paura' })
  expect(rolls(after)).toEqual(rolls(before))
  expect(after.combat.adversaries[0]).toMatchObject({ stressMarked: 2, hpMarked: 1 })
  expect(after.log.filter((entry: { text: string }) => entry.text.includes('revocata la Speranza del fallimento di Coraggio'))).toHaveLength(1)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await expect(dice.getByText('Successo con Paura', { exact: true })).toBeVisible()
  await expect(dice.getByRole('button', { name: courage, exact: true })).toHaveCount(0)
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  expect(await read(page)).toEqual(after)
})

test('la carta importata richiede opt-in dedicato, conservato al reload senza costi o segnalini persi', async ({ page }) => {
  const dice = await seed(page, { enabled: false })
  await expect(dice.getByLabel(chooseTerror, { exact: true })).toHaveCount(0)
  expect((await read(page)).pcs[0].domainCards[0].mechanic).toBeUndefined()
  await dice.getByLabel('Chiudi', { exact: true }).click()
  await page.goto('/#/pg/p/origini')
  await page.getByLabel(binding, { exact: true }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Attivare gli automatismi di Terrorizzare?', exact: true })
  await dialog.getByRole('button', { name: 'Attiva automatismi', exact: true }).click()
  await page.reload()
  await expect(page.getByLabel(binding, { exact: true })).toBeChecked()
  const saved = await read(page)
  expect(saved.pcs[0].domainCards[0]).toMatchObject({ mechanic: 'dread-terrify', tokens: 2, card: { name: 'Terrorizzare', level: 3, recallCost: 1, source: 'import' } })
  expect(saved.pcs[0]).toMatchObject({ hope: 3, hpMarked: 1, stressMarked: 1 })
  expect(saved.fear).toBe(4); expect(saved.log.filter((entry: { kind: string }) => entry.kind === 'roll')).toHaveLength(0)
})
