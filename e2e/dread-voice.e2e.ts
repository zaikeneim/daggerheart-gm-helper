import { expect, test, type Locator, type Page } from '@playwright/test'

const chooseVoice = 'Questo Tiro Incantesimo è Voce del Terrore'
const visible = 'Confermo che il bersaglio di Voce del Terrore sia visibile'
const consent = 'Confermo Voce del Terrore sul bersaglio fissato ed effetti non ancora applicati'
const successConsent = 'Confermo che Voce del Terrore senza Difficoltà sia riuscita'
const resolve = 'Voce del Terrore · risolvi effetto…'
const apply = 'Applica Stress e Trattenuto'
const binding = 'Automatismi verificati · Voce del Terrore'

async function seed(page: Page, options: { enabled?: boolean; fullStress?: boolean; courage?: boolean } = {}) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ enabled, fullStress, courage }) => {
    const key = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const card = { id: 'voice-owned', card: { id: 'import-invented', name: 'Voce del Terrore', domain: 'Dread', level: 1, type: 'Spell', recallCost: 0, source: 'import', text: 'Descrizione originale inventata' }, inLoadout: true, exhausted: false, tokens: 2, ...(enabled ? { mechanic: 'dread-voice-of-terror' } : {}) }
    const pc = {
      ...base, id: 'p', name: 'Incantatore inventato', classId: 'wizard', subclass: '', coreRules: 'manual', level: 1, spellcastTrait: 'knowledge', traits: { ...base.traits, knowledge: 2 },
      hope: 3, hpMarked: 1, hpMax: 6, stressMarked: 1, stressMax: 6, hf: {}, classState: {}, domainCards: [card],
      primaryWeapon: { id: 'w', name: 'Arma magica inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Knowledge', range: 'Far', damage: 'd6+2', damageType: 'mag', burden: 1, feature: '' }, secondaryWeapon: null,
      ...(courage ? { classId: 'warrior', subclass: 'Chiamata del Coraggio', level: 5, multiclass: { classId: 'warlock', subclass: "Patto dell'Ira", spellcastTrait: 'knowledge' } } : {}),
    }
    localStorage.setItem(`${key}pcs`, JSON.stringify([pc, { ...base, id: 'out', name: 'Assente inventato', hope: 6 }]))
    const campaign = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Prova originale', status: 'active', pcIds: ['p'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${key}campaign`, JSON.stringify(campaign))
    const template = { id: 't', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 5, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: 'Descrizione inventata', motives: '', attackName: 'Attacco inventato', experiences: [], features: [] }
    localStorage.setItem(`${key}combat`, JSON.stringify({ id: 'c', name: 'Prova originale', startedAt: 0, environment: null, adversaries: ['a', 'b'].map((id) => ({ id, label: `Bersaglio ${id}`, template, hpMarked: id === 'a' && fullStress ? 4 : 1, stressMarked: id === 'a' ? fullStress ? 3 : 1 : 0, defeated: false, acted: false, tokens: 0, conditions: id === 'a' ? ['restrained'] : [], effects: id === 'a' ? [{ id: 'independent', name: 'Altra fonte inventata', source: 'GM', conditions: ['vulnerable'] }] : [], notes: 'Nota originale inventata' })) }))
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
function unchangedRewards(after: Saved, before: Saved) {
  expect({ ...after.pcs[0], effects: undefined }).toEqual({ ...before.pcs[0], effects: undefined })
  expect(after.pcs[1]).toEqual(before.pcs[1])
  expect(after.fear).toBe(before.fear)
  expect(after.lastRoll).toEqual({ ...before.lastRoll, label: after.lastRoll.label })
  expect(rolls(after)).toEqual(rolls(before))
}
async function prepare(dice: Locator, targetId = 'a') {
  await dice.getByLabel(chooseVoice, { exact: true }).check()
  await dice.getByRole('combobox', { name: 'Bersaglio di Voce del Terrore', exact: true }).selectOption(targetId)
  await dice.getByLabel(visible, { exact: true }).check()
}
async function register(dice: Locator, options: { difficulty?: string; hopeDie?: string; fearDie?: string } = {}) {
  await dice.getByLabel('Difficoltà', { exact: true }).fill(options.difficulty ?? '5')
  await dice.getByLabel('Dado Speranza', { exact: true }).fill(options.hopeDie ?? '11')
  await dice.getByLabel('Dado Paura', { exact: true }).fill(options.fearDie ?? '2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
}
async function open(page: Page) {
  await page.getByRole('button', { name: resolve, exact: true }).click()
  return page.getByRole('dialog', { name: 'Voce del Terrore · conseguenza', exact: true })
}

test('scelta e visibilità prima del tiro; conseguenza atomica una volta e dialogo desktop', async ({ page }, info) => {
  const dice = await seed(page)
  await dice.getByLabel('Danni dell’incantesimo', { exact: true }).fill('2d8+3')
  await dice.getByLabel(chooseVoice, { exact: true }).check()
  await expect(dice.getByLabel('Danni dell’incantesimo', { exact: true })).toHaveValue('')
  await expect(dice.getByLabel('Danni dell’incantesimo', { exact: true })).toBeDisabled()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('11')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  const record = dice.getByRole('button', { name: 'Registra il tiro', exact: true })
  await expect(record).toBeDisabled()
  await dice.getByRole('combobox', { name: 'Bersaglio di Voce del Terrore', exact: true }).selectOption('a')
  await expect(record).toBeDisabled()
  await dice.getByLabel(visible, { exact: true }).check()
  await expect(record).toBeEnabled(); await record.click()
  const before = await read(page)
  expect(before.pcs[0].hope).toBe(4); expect(before.fear).toBe(4)
  await expect(dice.getByRole('button', { name: /^Tira danni/ })).toHaveCount(0)
  let dialog = await open(page)
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await read(page)).toEqual(before)
  dialog = await open(page)
  const confirm = dialog.getByRole('button', { name: apply, exact: true })
  await expect(confirm).toBeDisabled()
  await dialog.getByLabel(consent, { exact: true }).check()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dialog.screenshot({ path: info.outputPath(`voce-del-terrore-${width}.png`) })
    const bounds = await dialog.boundingBox()
    expect(bounds).not.toBeNull(); expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await confirm.click()
  await expect(dialog.getByRole('status')).toContainText('Bersaglio a: Stress forzato risolto')
  const after = await read(page)
  expect(after.combat.adversaries[0]).toMatchObject({ stressMarked: 2, hpMarked: 1, conditions: ['restrained'], effects: [{ id: 'independent', conditions: ['vulnerable'] }, { conditions: ['restrained'] }] })
  expect(after.combat.adversaries[1]).toEqual(before.combat.adversaries[1])
  expect(after.pcs[0].effects.filter((effect: { id: string }) => effect.id.startsWith('dread:voice-of-terror:used:'))).toHaveLength(1)
  unchangedRewards(after, before)
  await expect(dialog.getByRole('button', { name: apply, exact: true })).toHaveCount(0)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  await expect(dice.getByText('Voce del Terrore già risolta: il GM decide quando termina la causa temporanea di Trattenuto.', { exact: true })).toBeVisible()
  expect(await read(page)).toEqual(after)
})

test('un Incantesimo generico e un’arma magica non concedono Voce né una scelta retroattiva', async ({ page }) => {
  const dice = await seed(page), initial = await read(page)
  await register(dice)
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  await prepare(dice)
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await expect(dice.getByLabel(chooseVoice, { exact: true })).toHaveCount(0)
  await register(dice)
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  expect((await read(page)).combat).toEqual(initial.combat)
})

test('reazione e anteprima disabilitano la scelta dedicata e non risolvono effetti', async ({ page }) => {
  const dice = await seed(page)
  await prepare(dice)
  await dice.getByLabel('Tiro di reazione', { exact: true }).check()
  await expect(dice.getByLabel(chooseVoice, { exact: true })).toBeDisabled()
  await register(dice)
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  await dice.getByLabel('Tiro di reazione', { exact: true }).uncheck()
  await dice.getByLabel('Applica Speranza/Paura', { exact: true }).uncheck()
  await expect(dice.getByLabel(chooseVoice, { exact: true })).toBeDisabled()
  const before = await read(page)
  await register(dice)
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  const after = await read(page)
  expect(after.pcs).toEqual(before.pcs); expect(after.fear).toBe(before.fear); expect(after.combat).toEqual(before.combat)
})

test('il fallimento di Voce non aggiunge Stress o Trattenuto e non apre conseguenze', async ({ page }) => {
  const dice = await seed(page), initial = await read(page)
  await prepare(dice); await register(dice, { difficulty: '40', hopeDie: '2', fearDie: '10' })
  await expect(dice.getByText('Fallimento con Paura', { exact: true })).toBeVisible()
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  const after = await read(page)
  expect(after.combat).toEqual(initial.combat); expect(after.pcs[0].hope).toBe(3); expect(after.fear).toBe(5)
  expect(after.pcs[0].effects?.some((effect: { id: string }) => effect.id.startsWith('dread:voice-of-terror:used:')) ?? false).toBe(false)
})

test('Stress pieno converte soltanto il traboccamento in PF anche su successo con Paura', async ({ page }) => {
  const dice = await seed(page, { fullStress: true })
  await prepare(dice); await register(dice, { hopeDie: '2', fearDie: '10' })
  const before = await read(page), dialog = await open(page)
  await dialog.getByLabel(consent, { exact: true }).check()
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText('1 PF da traboccamento')
  const after = await read(page)
  expect(after.combat.adversaries[0]).toMatchObject({ stressMarked: 3, hpMarked: 5, defeated: true })
  expect(after.combat.adversaries[0].effects.some((effect: { conditions: string[] }) => effect.conditions.includes('restrained'))).toBe(true)
  expect(after.combat.adversaries[1]).toEqual(before.combat.adversaries[1])
  unchangedRewards(after, before); expect(after.fear).toBe(5)
})

test('cambiare i controlli dopo il tiro conserva il bersaglio fissato e il dialogo non lo risceglie', async ({ page }) => {
  const dice = await seed(page)
  await prepare(dice, 'a'); await register(dice)
  await prepare(dice, 'b')
  const before = await read(page), dialog = await open(page)
  await expect(dialog).toContainText('Bersaglio fissato al tiro: Bersaglio a')
  await expect(dialog.getByRole('combobox')).toHaveCount(0)
  await dialog.getByLabel(consent, { exact: true }).check()
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  const after = await read(page)
  expect(after.combat.adversaries[0].stressMarked).toBe(2)
  expect(after.combat.adversaries[1]).toEqual(before.combat.adversaries[1])
  unchangedRewards(after, before)
})

test('binding rimosso dal salvataggio invalida il dialogo e resta disattivato dopo reload', async ({ page }) => {
  const dice = await seed(page)
  await prepare(dice); await register(dice)
  const dialog = await open(page)
  await dialog.getByLabel(consent, { exact: true }).check()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    delete pcs[0].domainCards[0].mechanic
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  const before = await read(page)
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(before)
  await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const freshDice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await freshDice.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p')
  await freshDice.getByRole('checkbox', { name: /^Tiro da incantatore/ }).check()
  await expect(freshDice.getByLabel(chooseVoice, { exact: true })).toHaveCount(0)
  expect((await read(page)).pcs[0].domainCards[0].mechanic).toBeUndefined()
})

test('una modifica concorrente della Paura non viene sovrascritta dalla conseguenza', async ({ page, context }) => {
  const dice = await seed(page)
  await prepare(dice); await register(dice)
  const dialog = await open(page)
  await dialog.getByLabel(consent, { exact: true }).check()
  const other = await context.newPage(); await other.goto('/#/sessione')
  await other.evaluate(() => localStorage.setItem('daggerheart-gm-helper:fear', '1'))
  await other.close()
  const before = await read(page)
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(before)
  expect(before.fear).toBe(1)
})

test('senza Difficoltà richiede successo esplicito e aggiorna la label senza ripremiare il tiro', async ({ page }) => {
  const dice = await seed(page)
  await prepare(dice); await register(dice, { difficulty: '', hopeDie: '2', fearDie: '10' })
  const before = await read(page)
  expect(before.lastRoll.label).toBe('con Paura')
  const dialog = await open(page), confirm = dialog.getByRole('button', { name: apply, exact: true })
  await expect(confirm).toBeDisabled()
  await dialog.getByLabel(consent, { exact: true }).check()
  await expect(confirm).toBeDisabled(); expect(await read(page)).toEqual(before)
  await dialog.getByLabel(successConsent, { exact: true }).check()
  await expect(confirm).toBeEnabled(); await confirm.click()
  const after = await read(page)
  expect(after.lastRoll.label).toBe('Successo con Paura')
  expect(after.combat.adversaries[0].stressMarked).toBe(2)
  unchangedRewards(after, before)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await expect(dice.getByText('Successo con Paura', { exact: true })).toBeVisible()
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
})

test('la carta importata richiede il proprio opt-in, conservato dopo ricaricamento', async ({ page }) => {
  const dice = await seed(page, { enabled: false })
  await expect(dice.getByLabel(chooseVoice, { exact: true })).toHaveCount(0)
  expect((await read(page)).pcs[0].domainCards[0].mechanic).toBeUndefined()
  await dice.getByLabel('Chiudi', { exact: true }).click()
  await page.goto('/#/pg/p/origini')
  await page.getByLabel(binding, { exact: true }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Attivare gli automatismi di Voce del Terrore?', exact: true })
  await expect(dialog).toContainText('L’attivazione è gratuita')
  await dialog.getByRole('button', { name: 'Attiva automatismi', exact: true }).click()
  await page.reload()
  await expect(page.getByLabel(binding, { exact: true })).toBeChecked()
  const saved = await read(page)
  expect(saved.pcs[0].domainCards[0]).toMatchObject({ mechanic: 'dread-voice-of-terror', tokens: 2 })
  expect(saved.pcs[0]).toMatchObject({ hope: 3, hpMarked: 1, stressMarked: 1 })
  expect(saved.fear).toBe(4)
})

test('confermare il successo ignoto revoca il premio di Coraggio insieme agli effetti di Voce', async ({ page }) => {
  const dice = await seed(page, { courage: true })
  await prepare(dice); await register(dice, { difficulty: '', hopeDie: '2', fearDie: '10' })
  const before = await read(page)
  expect(before.pcs[0].hope).toBe(3); expect(before.fear).toBe(5)
  const courage = 'Conferma fallimento con Paura: Coraggio +1 Speranza'
  await dice.getByRole('button', { name: courage, exact: true }).click()
  const claimed = await read(page)
  expect(claimed.pcs[0].hope).toBe(4)
  const dialog = await open(page)
  await expect(dialog).toContainText('Il successo revoca anche la Speranza ottenuta confermando il fallimento con Coraggio.')
  await dialog.getByLabel(consent, { exact: true }).check()
  await dialog.getByLabel(successConsent, { exact: true }).check()
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0].hope).toBe(claimed.pcs[0].hope - 1)
  expect({ ...after.pcs[0], hope: undefined, effects: undefined }).toEqual({ ...claimed.pcs[0], hope: undefined, effects: undefined })
  expect(after.pcs[1]).toEqual(before.pcs[1]); expect(after.fear).toBe(before.fear)
  expect(after.combat.adversaries[0]).toMatchObject({ stressMarked: 2, hpMarked: 1 })
  expect(after.combat.adversaries[0].effects.some((effect: { conditions: string[] }) => effect.conditions.includes('restrained'))).toBe(true)
  expect(after.lastRoll).toEqual({ ...before.lastRoll, label: 'Successo con Paura' })
  expect(rolls(after)).toEqual(rolls(before))
  expect(after.log.filter((entry: { text: string }) => entry.text.includes('revocata la Speranza del fallimento di Coraggio'))).toHaveLength(1)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await expect(dice.getByRole('button', { name: courage, exact: true })).toHaveCount(0)
  await expect(dice.getByRole('button', { name: resolve, exact: true })).toHaveCount(0)
  await expect(dice.getByText('Successo con Paura', { exact: true })).toBeVisible()
  await dice.getByLabel('Difficoltà', { exact: true }).fill('40')
  await expect(dice.getByText('Successo con Paura', { exact: true })).toBeVisible()
  expect(await read(page)).toEqual(after)
})
