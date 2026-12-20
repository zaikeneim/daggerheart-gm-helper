import { expect, test, type Locator, type Page } from '@playwright/test'

const command = 'Trauma Condiviso · trasferisci PF…'
const title = 'Trauma Condiviso · trasferimento tra PG'
const donorConsent = 'Confermo che il donatore sia consenziente e in Mischia'
const recipientConsent = 'Confermo che il destinatario sia consenziente e in Mischia'
const apply = 'Trasferisci PF e consuma l’utilizzo'
const binding = 'Automatismi verificati · Trauma Condiviso'
const useId = 'dread:shared-trauma:use'
const names = ['Curatore inventato', 'Donatore inventato', 'Destinatario inventato']

async function seed(page: Page, options: { enabled?: boolean; generic?: boolean; spent?: boolean; lastHp?: boolean; unconscious?: boolean; deadDonor?: boolean } = {}) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ enabled, generic, spent, lastHp, unconscious, deadDonor }) => {
    const key = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const card = { id: 'trauma-owned', card: { id: 'import-invented', name: 'Trauma Condiviso', domain: 'Dread', level: 3, type: 'Spell', recallCost: 1, source: 'import', text: 'Descrizione originale inventata' }, inLoadout: true, exhausted: generic, tokens: 3, ...(enabled ? { mechanic: 'dread-shared-trauma' } : {}), ...(generic ? { usage: { max: 1, used: 1, refresh: 'longRest', hopeCost: 2, stressCost: 1, armorCost: 0 } } : {}) }
    const independent = { id: 'independent', name: 'Risorsa inventata', source: 'GM', current: 2, max: 3, refresh: 'manual' }
    const owner = { ...base, id: 'p', name: 'Curatore inventato', classId: 'warlock', subclass: "Patto dell'Ira", coreRules: 'manual', level: 3, spellcastTrait: 'presence', hpMax: 6, hpMarked: 1, hope: 3, stressMax: 6, stressMarked: 2, dead: false, unconscious: false, hf: {}, classState: {}, domainCards: [card], resources: [independent, ...(spent ? [{ id: 'dread:shared-trauma:use', name: 'Trauma Condiviso', source: 'Carta dominio', current: 0, max: 1, refresh: 'rest' }] : [])] }
    const form = { name: 'Bestia inventata', formIds: ['invented-form'], tier: 1, kind: 'standard', traitBonuses: { agility: 1 }, evasion: 1, attack: { range: 'Melee', trait: 'agility', damage: 'd6', damageType: 'phy' }, damageBonus: 0, thresholds: 0, advantages: [], features: [], fragile: false, since: 1 }
    const donor = { ...base, id: 'd', name: 'Donatore inventato', classId: 'druid', subclass: 'Custode degli Elementi', coreRules: 'manual', hpMax: 6, hpMarked: lastHp ? 5 : 1, hope: 2, stressMax: 6, stressMarked: 1, dead: deadDonor, unconscious: false, hf: {}, classState: {}, domainCards: [], beastform: lastHp ? form : null }
    const recipient = { ...base, id: 'r', name: 'Destinatario inventato', coreRules: 'manual', hpMax: 6, hpMarked: unconscious ? 6 : 4, hope: 1, stressMax: 6, stressMarked: 3, dead: false, unconscious, domainCards: [] }
    const outside = { ...base, id: 'out', name: 'Assente inventato', hpMax: 6, hpMarked: 2, hope: 5, resources: [{ ...independent, current: 1 }] }
    localStorage.setItem(`${key}pcs`, JSON.stringify([owner, donor, recipient, outside]))
    const campaign = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Prova originale', status: 'active', pcIds: ['p', 'd', 'r'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${key}campaign`, JSON.stringify(campaign))
    localStorage.setItem(`${key}fear`, '4')
    localStorage.setItem(`${key}combat`, 'null')
    localStorage.setItem(`${key}log`, '[]')
    localStorage.setItem(`${key}lastRoll`, 'null')
  }, { enabled: options.enabled ?? true, generic: options.generic ?? false, spent: options.spent ?? false, lastHp: options.lastHp ?? false, unconscious: options.unconscious ?? false, deadDonor: options.deadDonor ?? false })
  await page.goto('/#/pg/p/origini'); await page.reload()
}

const read = (page: Page) => page.evaluate(() => {
  const key = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${key}pcs`)!), fear: Number(localStorage.getItem(`${key}fear`)), combat: JSON.parse(localStorage.getItem(`${key}combat`)!), lastRoll: JSON.parse(localStorage.getItem(`${key}lastRoll`)!), log: JSON.parse(localStorage.getItem(`${key}log`)!) }
})
type Saved = Awaited<ReturnType<typeof read>>
const use = (saved: Saved) => saved.pcs[0].resources?.find((resource: { id: string }) => resource.id === useId)
function unchangedRollResources(after: Saved, before: Saved) {
  expect(after.fear).toBe(before.fear); expect(after.combat).toEqual(before.combat); expect(after.lastRoll).toEqual(before.lastRoll)
  expect(after.log.filter((entry: { kind: string }) => entry.kind === 'roll')).toEqual(before.log.filter((entry: { kind: string }) => entry.kind === 'roll'))
  for (const index of [0, 1, 2, 3]) {
    expect(after.pcs[index].hope).toBe(before.pcs[index].hope)
    expect(after.pcs[index].stressMarked).toBe(before.pcs[index].stressMarked)
  }
  expect(after.pcs[3]).toEqual(before.pcs[3])
}
async function open(page: Page) {
  await page.getByRole('button', { name: command, exact: true }).click()
  return page.getByRole('dialog', { name: title, exact: true })
}
async function choose(dialog: Locator, donor = 'd', recipient = 'r', amount = '2') {
  await dialog.getByRole('combobox', { name: 'Donatore di Trauma Condiviso', exact: true }).selectOption(donor)
  await dialog.getByRole('combobox', { name: 'Destinatario di Trauma Condiviso', exact: true }).selectOption(recipient)
  await dialog.getByRole('spinbutton', { name: 'PF da trasferire', exact: true }).fill(amount)
}
async function consent(dialog: Locator) {
  await dialog.getByLabel(donorConsent, { exact: true }).check()
  await dialog.getByLabel(recipientConsent, { exact: true }).check()
}
async function toggle(page: Page, enabled: boolean) {
  await page.getByLabel(binding, { exact: true }).click()
  const dialog = page.getByRole('alertdialog', { name: enabled ? 'Attivare gli automatismi di Trauma Condiviso?' : 'Disattivare gli automatismi della carta?', exact: true })
  await dialog.getByRole('button', { name: enabled ? 'Attiva automatismi' : 'Disattiva automatismi', exact: true }).click()
}

test('il possessore può donare: PF esatti e utilizzo insieme, senza tiro o costo; dialogo desktop', async ({ page }, info) => {
  await seed(page)
  const before = await read(page), dialog = await open(page)
  await choose(dialog, 'p', 'r', '2')
  await expect(dialog.getByRole('button', { name: apply, exact: true })).toBeDisabled()
  await dialog.getByLabel(donorConsent, { exact: true }).check()
  await expect(dialog.getByRole('button', { name: apply, exact: true })).toBeDisabled()
  await dialog.getByLabel(recipientConsent, { exact: true }).check()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dialog.screenshot({ path: info.outputPath(`trauma-condiviso-${width}.png`) })
    const bounds = await dialog.boundingBox()
    expect(bounds).not.toBeNull(); expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  const status = dialog.getByRole('status')
  await expect(status).toContainText('Curatore inventato'); await expect(status).toContainText('Destinatario inventato'); await expect(status).toContainText('2')
  const after = await read(page)
  expect(after.pcs[0].hpMarked).toBe(3); expect(after.pcs[2].hpMarked).toBe(2)
  expect(after.pcs[1]).toEqual(before.pcs[1])
  expect(use(after)).toMatchObject({ current: 0, max: 1, refresh: 'rest' })
  expect(after.pcs[0].resources.find((resource: { id: string }) => resource.id === 'independent')).toEqual(before.pcs[0].resources[0])
  unchangedRollResources(after, before)
  await expect(dialog.getByRole('button', { name: apply, exact: true })).toHaveCount(0)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await expect(page.getByRole('button', { name: command, exact: true })).toBeDisabled()
  await page.reload(); expect((await read(page)).pcs).toEqual(after.pcs)
})

test('annullare conserva il tavolo; cambiare quantità, donatore o destinatario richiede nuove conferme', async ({ page }) => {
  await seed(page)
  const before = await read(page), dialog = await open(page)
  await choose(dialog); await consent(dialog)
  await dialog.getByRole('spinbutton', { name: 'PF da trasferire', exact: true }).fill('1')
  await expect(dialog.getByLabel(donorConsent, { exact: true })).not.toBeChecked()
  await expect(dialog.getByLabel(recipientConsent, { exact: true })).not.toBeChecked()
  await consent(dialog)
  await dialog.getByRole('combobox', { name: 'Donatore di Trauma Condiviso', exact: true }).selectOption('p')
  await expect(dialog.getByLabel(donorConsent, { exact: true })).not.toBeChecked()
  await expect(dialog.getByLabel(recipientConsent, { exact: true })).not.toBeChecked()
  await consent(dialog)
  await dialog.getByRole('combobox', { name: 'Destinatario di Trauma Condiviso', exact: true }).selectOption('d')
  await expect(dialog.getByLabel(donorConsent, { exact: true })).not.toBeChecked()
  await expect(dialog.getByLabel(recipientConsent, { exact: true })).not.toBeChecked()
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await read(page)).toEqual(before)
})

test('quantità invalide non trasferiscono PF; morti e stesso PG sono disabilitati, assenti esclusi', async ({ page }) => {
  await seed(page, { deadDonor: true })
  const before = await read(page), dialog = await open(page)
  const donors = dialog.getByRole('combobox', { name: 'Donatore di Trauma Condiviso', exact: true })
  const recipients = dialog.getByRole('combobox', { name: 'Destinatario di Trauma Condiviso', exact: true })
  await expect(donors.locator('option[value="out"]')).toHaveCount(0)
  await expect(recipients.locator('option[value="out"]')).toHaveCount(0)
  await expect(donors.locator('option[value="d"]')).toHaveJSProperty('disabled', true)
  await expect(recipients.locator('option[value="d"]')).toHaveJSProperty('disabled', true)
  await choose(dialog, 'p', 'r', '1')
  await expect(recipients.locator('option[value="p"]')).toHaveJSProperty('disabled', true)
  for (const amount of ['0', '-1', '1.5', '5', '6']) {
    await dialog.getByRole('spinbutton', { name: 'PF da trasferire', exact: true }).fill(amount)
    await consent(dialog)
    const submit = dialog.getByRole('button', { name: apply, exact: true })
    await expect(submit).toBeDisabled()
    expect(await read(page)).toEqual(before)
  }
})

test('il donatore può perdere l’ultimo PF e lascia immediatamente la Forma Bestiale', async ({ page }) => {
  await seed(page, { lastHp: true })
  const before = await read(page), dialog = await open(page)
  expect(before.pcs[1].beastform).not.toBeNull()
  await choose(dialog, 'd', 'r', '1'); await consent(dialog)
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  const after = await read(page)
  expect(after.pcs[1]).toMatchObject({ hpMarked: 6, dead: false, beastform: null })
  expect(after.pcs[2].hpMarked).toBe(3)
  expect(use(after)?.current).toBe(0)
  unchangedRollResources(after, before)
})

test('curare un destinatario incosciente recupera esattamente i PF donati e lo risveglia', async ({ page }) => {
  await seed(page, { unconscious: true })
  const before = await read(page), dialog = await open(page)
  await choose(dialog, 'd', 'r', '2'); await consent(dialog)
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  const after = await read(page)
  expect(after.pcs[1].hpMarked).toBe(3)
  expect(after.pcs[2]).toMatchObject({ hpMarked: 4, unconscious: false, dead: false })
  expect(use(after)?.current).toBe(0)
  unchangedRollResources(after, before)
})

test('disattivare, riattivare e scambiare la carta dalla riserva non rinnovano l’utilizzo', async ({ page }) => {
  await seed(page, { spent: true })
  const before = await read(page)
  await expect(page.getByRole('button', { name: command, exact: true })).toBeDisabled()
  await toggle(page, false); await toggle(page, true)
  await expect(page.getByRole('button', { name: command, exact: true })).toBeDisabled()
  expect(use(await read(page))).toEqual(use(before))
  await page.getByRole('button', { name: '→ Riserva', exact: true }).click()
  expect(use(await read(page))).toEqual(use(before))
  await expect(page.getByRole('button', { name: command, exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Scambio gratuito…', exact: true }).click()
  const recall = page.getByRole('dialog', { name: 'Scambio gratuito — Trauma Condiviso', exact: true })
  await recall.getByRole('button', { name: 'Conferma scambio gratuito', exact: true }).click()
  const after = await read(page)
  expect(use(after)).toEqual(use(before))
  expect(after.pcs[0].domainCards[0].inLoadout).toBe(true)
  await expect(page.getByRole('button', { name: command, exact: true })).toBeDisabled()
  unchangedRollResources(after, before)
})

for (const kind of ['breve', 'lungo'] as const) {
  test(`il riposo ${kind} completato rinnova Trauma Condiviso e conserva le risorse manuali degli assenti`, async ({ page }) => {
    await seed(page, { spent: true })
    const before = await read(page)
    await page.goto('/#/sessione')
    await page.getByRole('button', { name: 'Riposo', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Riposo', exact: true })
    await dialog.getByRole('button', { name: kind === 'breve' ? 'Riposo breve (~1 ora)' : 'Riposo lungo (alcune ore)', exact: true }).click()
    for (const name of names) for (const move of ['Prima', 'Seconda']) await dialog.getByLabel(`${move} mossa di ${name}`, { exact: true }).selectOption('none')
    await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
    const after = await read(page)
    expect(use(after)).toMatchObject({ current: 1, max: 1, refresh: 'rest' })
    expect(after.pcs[0].resources.find((resource: { id: string }) => resource.id === 'independent')).toEqual(before.pcs[0].resources[0])
    expect(after.pcs[3]).toEqual(before.pcs[3])
    await dialog.getByLabel('Chiudi', { exact: true }).click()
    await page.goto('/#/pg/p/origini')
    await expect(page.getByRole('button', { name: command, exact: true })).toBeEnabled()
  })
}

test('un salvataggio concorrente dei PG blocca trasferimento e consumo senza sovrascrivere i PF', async ({ page }) => {
  await seed(page)
  const dialog = await open(page)
  await choose(dialog); await consent(dialog)
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[1].hpMarked = 3
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  const before = await read(page)
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(before)
  expect(use(before)).toBeUndefined()
})

test('opt-in abilita il collegamento; Undo ripristina entrambi i PG e l’uso conservando il diario', async ({ page }) => {
  await seed(page, { enabled: false })
  const original = await read(page)
  await expect(page.getByRole('button', { name: command, exact: true })).toHaveCount(0)
  await toggle(page, true)
  const enabled = await read(page)
  expect(enabled.pcs[0].domainCards[0]).toMatchObject({ mechanic: 'dread-shared-trauma', exhausted: false, tokens: 3 })
  expect(enabled.pcs[0].domainCards[0].usage).toBeUndefined()
  expect(enabled.pcs[0].resources).toEqual(original.pcs[0].resources)
  unchangedRollResources(enabled, original)
  await page.reload()
  await expect(page.getByLabel(binding, { exact: true })).toBeChecked()
  const before = await read(page), dialog = await open(page)
  await choose(dialog); await consent(dialog)
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  const applied = await read(page)
  expect(applied.pcs[1].hpMarked).toBe(3); expect(applied.pcs[2].hpMarked).toBe(2); expect(use(applied)?.current).toBe(0)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).pcs).toEqual(before.pcs)
  const undone = await read(page)
  expect(use(undone)).toBeUndefined()
  expect(undone.log).toEqual(expect.arrayContaining(applied.log))
  expect(undone.log.some((entry: { kind: string; text: string }) => entry.kind === 'note' && entry.text.startsWith('Annullato:'))).toBe(true)
  unchangedRollResources(undone, before)
  const reopened = await open(page)
  await expect(reopened.getByLabel(donorConsent, { exact: true })).not.toBeChecked()
  await expect(reopened.getByLabel(recipientConsent, { exact: true })).not.toBeChecked()
})

test('opt-in conserva l’utilizzo generico già speso anche senza riserva dedicata precedente', async ({ page }) => {
  await seed(page, { enabled: false, generic: true })
  const before = await read(page)
  expect(use(before)).toBeUndefined()
  expect(before.pcs[0].domainCards[0]).toMatchObject({ exhausted: true, usage: { used: 1 } })
  await toggle(page, true)
  const after = await read(page)
  expect(after.pcs[0].domainCards[0]).toMatchObject({ mechanic: 'dread-shared-trauma', exhausted: false, tokens: 3 })
  expect(after.pcs[0].domainCards[0].usage).toBeUndefined()
  expect(use(after)).toMatchObject({ current: 0, max: 1, refresh: 'rest' })
  for (const index of [0, 1, 2, 3]) expect(after.pcs[index].hpMarked).toBe(before.pcs[index].hpMarked)
  unchangedRollResources(after, before)
  await expect(page.getByRole('button', { name: command, exact: true })).toBeDisabled()
  await page.reload()
  await expect(page.getByLabel(binding, { exact: true })).toBeChecked()
  await expect(page.getByRole('button', { name: command, exact: true })).toBeDisabled()
  expect((await read(page)).pcs).toEqual(after.pcs)
})
