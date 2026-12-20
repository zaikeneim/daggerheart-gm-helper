import { expect, test, type Locator, type Page } from '@playwright/test'

const actorName = 'Mutaforma inventato'
const allyName = 'Alleato inventato'
const setupTitle = 'Mutaforma · prima Maschera'
const featureLabel = 'Privilegio della Maschera'
const baselineLabel = 'Situazione dei massimi PF e Stress'
const hpBaseLabel = 'Massimo PF senza bonus automatici di origine e sottoclasse'
const stressBaseLabel = 'Massimo Stress senza bonus automatici di origine e sottoclasse'
const setupApply = 'Registra Maschera iniziale'
const firstMove = `Prima mossa di ${actorName}`
const secondMove = `Seconda mossa di ${actorName}`

interface SeedOptions {
  ancestry?: 'Gigante' | 'Umano'
  pending?: boolean
  stale?: boolean
  adjusted?: boolean
  wolf?: boolean
  heritageMode?: 'standard' | 'mixed' | 'custom'
  hpMarked?: number
  hpMax?: number
  stressMax?: number
}

async function seed(page: Page, options: SeedOptions = {}) {
  // Ogni fixture parte senza dialoghi o pannelli rimasti dal caso precedente del ciclo.
  await page.goto('/#/pg'); await page.reload()
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ ancestry = 'Gigante', pending = false, stale = false, adjusted = false, wolf = false, heritageMode = 'standard', hpMarked = 2, hpMax, stressMax }) => {
    const key = 'daggerheart-gm-helper:', existing = JSON.parse(localStorage.getItem(`${key}pcs`)!), base = existing[existing.length - 1]
    const currentName = heritageMode === 'mixed' ? 'Retaggio inventato' : heritageMode === 'custom' ? 'Origine inventata' : ancestry
    const firstSource = heritageMode === 'mixed' ? 'Gigante' : currentName
    const secondSource = heritageMode === 'mixed' ? 'Aetheris' : currentName
    const heritage = {
      ancestry: { mode: heritageMode, ancestries: heritageMode === 'mixed' ? ['Gigante', 'Aetheris'] : heritageMode === 'custom' ? [] : [ancestry], firstFrom: firstSource, secondFrom: secondSource, features: [{ name: 'Primo privilegio inventato', text: 'Descrizione originale del primo privilegio.', source: firstSource }, { name: 'Secondo privilegio inventato', text: 'Descrizione originale del secondo privilegio.', source: secondSource }], notes: 'Storia del retaggio inventata' },
      community: { mode: 'custom', basis: 'ideal', feature: { name: 'Privilegio comunitario inventato', text: 'Descrizione comunitaria originale.', source: 'Comunità inventata' }, others: 'Altre comunità nella storia', notes: 'Storia comunitaria inventata' },
    }
    const manual = { id: 'manual-invented', name: 'Risorsa inventata', source: 'GM', current: 2, max: 3, refresh: 'manual' }
    const pc = {
      ...base, id: 'p', name: 'Mutaforma inventato', classId: 'wizard', subclass: 'Scuola della Conoscenza', subclassStage: 'foundation', coreRules: 'automatic', level: 3, proficiency: 2,
      ancestry: currentName, community: 'Comunità inventata', heritage, hpMax: hpMax ?? (adjusted || heritageMode === 'custom' || ancestry === 'Umano' ? 6 : 7), hpMarked,
      stressMax: stressMax ?? (ancestry === 'Umano' && !adjusted ? 6 : 5), stressMarked: 2, hope: 2, dead: false, unconscious: false,
      hf: { favor: 7, feedTokens: 4, focus: 2, toxins: 3, talismanTokens: 2, ...(pending || stale ? { transformation: 'shapeshifter' } : wolf ? { transformation: 'werewolf', wolfForm: true } : {}), ...(stale ? { shapeshifter: { ancestry: 'chiave-obsoleta-inventata', feature: 0 } } : {}) },
      resources: [manual], effects: [], classState: {}, advancements: [], domainCards: [], beastform: null, companion: null, multiclass: undefined,
      notes: 'GM_ONLY storia inventata', primaryWeapon: null, secondaryWeapon: null,
    }
    const ally = { ...base, id: 'ally', name: 'Alleato inventato', classId: 'wizard', subclass: 'Scuola della Conoscenza', coreRules: 'manual', hpMax: 6, hpMarked: 2, stressMax: 5, stressMarked: 2, hope: 2, hf: {}, classState: {}, resources: [{ ...manual, id: 'ally-manual', current: 1 }], effects: [], domainCards: [] }
    const outside = { ...ally, id: 'outside', name: 'Assente inventato', hpMarked: 3, hope: 5, resources: [{ ...manual, id: 'outside-manual', current: 0 }] }
    localStorage.setItem(`${key}pcs`, JSON.stringify([pc, ally, outside]))
    const campaign = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Prova originale', status: 'active', pcIds: ['p', 'ally'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    campaign.trackers = []; campaign.tables = []; campaign.npcs = []; delete campaign.feast
    localStorage.setItem(`${key}campaign`, JSON.stringify(campaign))
    localStorage.setItem(`${key}fear`, '4')
    localStorage.setItem(`${key}combat`, 'null')
    localStorage.setItem(`${key}countdowns`, '[]')
    localStorage.setItem(`${key}log`, '[]')
    localStorage.setItem(`${key}lastRoll`, 'null')
  }, options)
  await page.goto('/#/pg/p/origini'); await page.reload()
}

const read = (page: Page) => page.evaluate(() => {
  const key = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${key}pcs`)!), campaign: JSON.parse(localStorage.getItem(`${key}campaign`)!), fear: Number(localStorage.getItem(`${key}fear`)), combat: JSON.parse(localStorage.getItem(`${key}combat`)!), countdowns: JSON.parse(localStorage.getItem(`${key}countdowns`)!), log: JSON.parse(localStorage.getItem(`${key}log`)!), lastRoll: JSON.parse(localStorage.getItem(`${key}lastRoll`)!) }
})
type Saved = Awaited<ReturnType<typeof read>>
const restEntries = (saved: Saved) => saved.log.filter((entry: { kind: string }) => entry.kind === 'rest')

async function openSetup(page: Page, entry: 'new' | 'legacy' | 'heritage' = 'new') {
  await page.goto(entry === 'heritage' ? '/#/pg/p/origini' : '/#/pg/p/espansioni')
  if (entry === 'new') await page.getByRole('combobox', { name: 'Trasformazione', exact: true }).selectOption('shapeshifter')
  else await page.getByRole('button', { name: entry === 'legacy' ? 'Configura Solo una Maschera…' : 'Registra il privilegio di Mutaforma…', exact: true }).click()
  return page.getByRole('dialog', { name: setupTitle, exact: true })
}
async function configure(page: Page, feature: '0' | '1', entry: 'new' | 'legacy' | 'heritage' = 'new', baseline?: 'legacy' | 'alreadyAdjusted') {
  const dialog = await openSetup(page, entry)
  await dialog.getByRole('combobox', { name: featureLabel, exact: true }).selectOption(feature)
  if (baseline) await dialog.getByRole('combobox', { name: baselineLabel, exact: true }).selectOption(baseline)
  await dialog.getByRole('button', { name: setupApply, exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText('Maschera registrata')
  await dialog.getByLabel('Chiudi', { exact: true }).click()
}
async function openRest(page: Page) {
  await page.goto('/#/sessione')
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Riposo', exact: true })
  for (const name of [actorName, allyName]) for (const move of ['Prima', 'Seconda']) await dialog.getByLabel(`${move} mossa di ${name}`, { exact: true }).selectOption('none')
  return dialog
}
async function chooseMask(dialog: Locator, ancestry: string, feature: '0' | '1', slot = 1) {
  await dialog.getByLabel(slot === 1 ? firstMove : secondMove, { exact: true }).selectOption('shapeshift')
  await dialog.getByRole('combobox', { name: `Origine Maschera ${slot} di ${actorName}`, exact: true }).selectOption({ label: ancestry })
  await dialog.getByRole('combobox', { name: `Privilegio Maschera ${slot} di ${actorName}`, exact: true }).selectOption(feature)
}
function unchangedSetupResources(after: Saved, before: Saved) {
  expect(after.pcs[0].hope).toBe(before.pcs[0].hope)
  expect(after.pcs[0].resources).toEqual(before.pcs[0].resources)
  expect(after.pcs[1]).toEqual(before.pcs[1]); expect(after.pcs[2]).toEqual(before.pcs[2])
  expect(after.fear).toBe(before.fear); expect(after.campaign).toEqual(before.campaign)
  expect(after.combat).toEqual(before.combat); expect(after.countdowns).toEqual(before.countdowns)
  expect(after.lastRoll).toEqual(before.lastRoll)
}
function completedShortRest(after: Saved, before: Saved) {
  expect(after.fear - before.fear).toBeGreaterThanOrEqual(1)
  expect(after.fear - before.fear).toBeLessThanOrEqual(4)
  expect(restEntries(after)).toHaveLength(restEntries(before).length + 1)
  expect(after.log.filter((entry: { kind: string }) => entry.kind === 'roll')).toEqual(before.log.filter((entry: { kind: string }) => entry.kind === 'roll'))
  expect(after.pcs[0].resources).toEqual(before.pcs[0].resources)
  expect(after.pcs[1]).toMatchObject({ hpMarked: 2, stressMarked: 2, hope: 2, resources: before.pcs[1].resources })
  expect(after.pcs[2]).toEqual(before.pcs[2])
}

test('attivazione esplicita: annullare conserva tutto; Gigante superiore mantiene 7 PF e inferiore ne mantiene 6', async ({ page }, info) => {
  for (const feature of ['0', '1'] as const) {
    await seed(page)
    const before = await read(page)
    let dialog = await openSetup(page)
    await expect(dialog.getByRole('combobox', { name: featureLabel, exact: true })).toHaveValue('')
    await expect(dialog.getByRole('combobox', { name: baselineLabel, exact: true })).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: setupApply, exact: true })).toBeDisabled()
    expect(await read(page)).toEqual(before)
    await dialog.getByRole('combobox', { name: featureLabel, exact: true }).selectOption(feature)
    expect(await read(page)).toEqual(before)
    await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
    expect(await read(page)).toEqual(before)
    dialog = await openSetup(page)
    await dialog.getByRole('combobox', { name: featureLabel, exact: true }).selectOption(feature)
    if (feature === '1') for (const width of [1280, 1600, 1920]) {
      await page.setViewportSize({ width, height: 1000 })
      await dialog.screenshot({ path: info.outputPath(`mutaforma-prima-maschera-${width}.png`) })
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
    }
    await dialog.getByRole('button', { name: setupApply, exact: true }).click()
    await expect(dialog.getByRole('status')).toContainText('Maschera registrata')
    const after = await read(page)
    expect(after.pcs[0]).toMatchObject({ hpMax: feature === '0' ? 7 : 6, hpMarked: 2, stressMax: 5, stressMarked: 2, hf: { transformation: 'shapeshifter', shapeshifter: { feature: Number(feature), ancestry: expect.any(String) } } })
    expect(after.pcs[0].hf.shapeshifter.ancestry.length).toBeGreaterThan(0)
    unchangedSetupResources(after, before)
    expect(after.log).toHaveLength(1)
    await dialog.getByLabel('Chiudi', { exact: true }).click()
  }
})

test('Umano legacy richiede privilegio e base espliciti: 6 Stress superiore, 5 inferiore', async ({ page }) => {
  for (const feature of ['0', '1'] as const) {
    await seed(page, { ancestry: 'Umano', pending: true })
    const before = await read(page), dialog = await openSetup(page, 'legacy')
    await expect(dialog.getByRole('combobox', { name: featureLabel, exact: true })).toHaveValue('')
    await expect(dialog.getByRole('combobox', { name: baselineLabel, exact: true })).toHaveValue('')
    await expect(dialog.getByRole('button', { name: setupApply, exact: true })).toBeDisabled()
    await dialog.getByRole('combobox', { name: featureLabel, exact: true }).selectOption(feature)
    await expect(dialog.getByRole('button', { name: setupApply, exact: true })).toBeDisabled()
    expect(await read(page)).toEqual(before)
    await dialog.getByRole('combobox', { name: baselineLabel, exact: true }).selectOption('legacy')
    await dialog.getByRole('button', { name: setupApply, exact: true }).click()
    const after = await read(page)
    expect(after.pcs[0]).toMatchObject({ hpMax: 6, stressMax: feature === '0' ? 6 : 5, hf: { shapeshifter: { feature: Number(feature) } } })
    unchangedSetupResources(after, before)
    expect(restEntries(after)).toHaveLength(0)
    await dialog.getByLabel('Chiudi', { exact: true }).click()
  }
})

test('la base già corretta registra la scelta senza sottrarre una seconda volta il PF del Gigante', async ({ page }) => {
  await seed(page, { pending: true, adjusted: true })
  const before = await read(page)
  await configure(page, '1', 'legacy', 'alreadyAdjusted')
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMax: 6, hpMarked: 2, stressMax: 5, stressMarked: 2, hf: { shapeshifter: { feature: 1 } } })
  unchangedSetupResources(after, before)
  await page.reload()
  expect((await read(page)).pcs).toEqual(after.pcs)
  await expect(page.getByRole('button', { name: 'Configura Solo una Maschera…', exact: true })).toHaveCount(0)
})

test('reload e disattivazione riattivazione conservano Maschera e riserve senza accumulare delta; la Forma di Lupo termina', async ({ page }) => {
  await seed(page, { wolf: true })
  const before = await read(page)
  await configure(page, '1')
  const active = await read(page), mask = active.pcs[0].hf.shapeshifter
  expect(active.pcs[0]).toMatchObject({ hpMax: 6, hf: { wolfForm: false, favor: 7, feedTokens: 4, focus: 2, toxins: 3, talismanTokens: 2 } })
  unchangedSetupResources(active, before)
  for (let cycle = 0; cycle < 2; cycle++) {
    await page.reload()
    expect((await read(page)).pcs[0].hpMax).toBe(6)
    await page.getByRole('combobox', { name: 'Trasformazione', exact: true }).selectOption('')
    const off = await read(page)
    expect(off.pcs[0]).toMatchObject({ hpMax: 7, hf: { transformation: null, shapeshifter: mask, wolfForm: false } })
    await configure(page, '1')
    const on = await read(page)
    expect(on.pcs[0]).toMatchObject({ hpMax: 6, stressMax: 5, hf: { transformation: 'shapeshifter', shapeshifter: mask, wolfForm: false, favor: 7, feedTokens: 4, focus: 2, toxins: 3, talismanTokens: 2 } })
    expect(on.pcs[0].resources).toEqual(before.pcs[0].resources)
  }
})

test('Cambiare Forma da Gigante inferiore a Umano superiore usa una mossa e lascia Prepararsi come seconda', async ({ page }) => {
  await seed(page); await configure(page, '1')
  const before = await read(page), dialog = await openRest(page)
  await chooseMask(dialog, 'Umano', '0')
  await dialog.getByLabel(secondMove, { exact: true }).selectOption('prepare')
  await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ ancestry: 'Umano', hpMax: 6, hpMarked: 2, stressMax: 6, stressMarked: 2, hope: 3, hf: { shapeshifter: { feature: 0 }, favor: 7, feedTokens: 4, focus: 2, toxins: 3, talismanTokens: 2 } })
  expect(after.pcs[0].hf.shapeshifter.ancestry).not.toBe(before.pcs[0].hf.shapeshifter.ancestry)
  completedShortRest(after, before)
  expect(restEntries(after)[0].text.match(/Cambiare Forma/g)).toHaveLength(1)
  await page.reload()
  expect((await read(page)).pcs).toEqual(after.pcs)
})

test('cambiare solo privilegio nella stessa origine occupa una mossa e applica il delta una volta', async ({ page }) => {
  await seed(page); await configure(page, '0')
  const before = await read(page), dialog = await openRest(page)
  await chooseMask(dialog, 'Gigante', '1')
  await dialog.getByLabel(secondMove, { exact: true }).selectOption('prepare')
  await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ ancestry: 'Gigante', hpMax: 6, hpMarked: 2, stressMax: 5, hope: 3, hf: { shapeshifter: { ancestry: before.pcs[0].hf.shapeshifter.ancestry, feature: 1 } } })
  expect(after.pcs[0].heritage).toEqual(before.pcs[0].heritage)
  completedShortRest(after, before)
  expect(restEntries(after)[0].text.match(/Cambiare Forma/g)).toHaveLength(1)
})

test('privilegio incompleto e annullamento non scrivono nulla; il breve interrotto non cambia Maschera o risorse', async ({ page }) => {
  await seed(page); await configure(page, '1')
  const before = await read(page)
  let dialog = await openRest(page)
  await dialog.getByLabel(firstMove, { exact: true }).selectOption('shapeshift')
  await expect(dialog.getByRole('combobox', { name: `Privilegio Maschera 1 di ${actorName}`, exact: true })).toHaveValue('')
  await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('privilegio')
  expect(await read(page)).toEqual(before)
  await dialog.getByRole('combobox', { name: `Origine Maschera 1 di ${actorName}`, exact: true }).selectOption({ label: 'Umano' })
  await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  expect(await read(page)).toEqual(before)
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await read(page)).toEqual(before)
  dialog = await openRest(page)
  await chooseMask(dialog, 'Umano', '0')
  await dialog.getByRole('checkbox', { name: /^Interrotto/ }).check()
  await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const interrupted = await read(page)
  expect(interrupted.pcs).toEqual(before.pcs); expect(interrupted.fear).toBe(before.fear)
  expect(interrupted.campaign).toEqual(before.campaign)
  expect(restEntries(interrupted)).toHaveLength(restEntries(before).length + 1)
  await expect(dialog).toContainText('Riposo breve interrotto: nessun beneficio')
})

test('un lungo interrotto vale come breve: cambia Maschera e cura solo d4 più rango', async ({ page }) => {
  await seed(page, { hpMarked: 4 }); await configure(page, '1')
  const before = await read(page), dialog = await openRest(page)
  await dialog.getByRole('button', { name: 'Riposo lungo (alcune ore)', exact: true }).click()
  await dialog.getByRole('checkbox', { name: /^Interrotto/ }).check()
  await chooseMask(dialog, 'Umano', '0')
  await dialog.getByLabel(secondMove, { exact: true }).selectOption('wounds')
  await dialog.getByLabel(`Dado mossa 2 di ${actorName}`, { exact: true }).fill('1')
  await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ ancestry: 'Umano', hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: 2, hope: 2, hf: { shapeshifter: { feature: 0 } } })
  completedShortRest(after, before)
  expect(restEntries(after)[0].text).toContain('riposo lungo interrotto')
})

test('origini miste e personalizzate registrano un solo indice mantenendo testi, fonti e comunità', async ({ page }) => {
  for (const heritageMode of ['mixed', 'custom'] as const) {
    await seed(page, { pending: true, heritageMode })
    const before = await read(page)
    await configure(page, '1', 'heritage', 'legacy')
    const after = await read(page)
    expect(after.pcs[0].heritage).toEqual(before.pcs[0].heritage)
    expect(after.pcs[0].community).toBe(before.pcs[0].community)
    expect(after.pcs[0].ancestry).toBe(before.pcs[0].ancestry)
    expect(after.pcs[0].hf.shapeshifter).toMatchObject({ feature: 1, ancestry: expect.any(String) })
    expect(after.pcs[0].hpMax).toBe(6)
    await expect(page.getByText(/1° privilegio \(superiore\) · inattivo con Mutaforma/)).toBeVisible()
    await expect(page.getByText(/2° privilegio \(inferiore\) · attivo/)).toBeVisible()
    unchangedSetupResources(after, before)
  }
})

test('un salvataggio concorrente dei PG blocca la prima configurazione senza correggere o sovrascrivere le tracce', async ({ page }) => {
  await seed(page, { ancestry: 'Umano', pending: true })
  const dialog = await openSetup(page, 'legacy')
  await dialog.getByRole('combobox', { name: featureLabel, exact: true }).selectOption('1')
  await dialog.getByRole('combobox', { name: baselineLabel, exact: true }).selectOption('legacy')
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[0].hpMarked = 3
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  const before = await read(page)
  await dialog.getByRole('button', { name: setupApply, exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Schede o campagna modificate')
  expect(await read(page)).toEqual(before)
  expect(before.pcs[0].hf.shapeshifter).toBeUndefined()
})

test('un salvataggio concorrente blocca cambio di Maschera, mosse normali, Paura e diario del riposo', async ({ page }) => {
  await seed(page); await configure(page, '1')
  const dialog = await openRest(page)
  await chooseMask(dialog, 'Umano', '0')
  await dialog.getByLabel(secondMove, { exact: true }).selectOption('prepare')
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[0].hpMarked = 1
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  const before = await read(page)
  await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(before)
})

test('una Maschera obsoleta richiede setup nel riposo; Undo ripristina profili, risorse e Paura dopo il cambio', async ({ page }) => {
  await seed(page, { ancestry: 'Umano', stale: true })
  const pending = await read(page)
  let dialog = await openRest(page)
  await dialog.getByLabel(firstMove, { exact: true }).selectOption('shapeshift')
  await expect(dialog.getByRole('combobox', { name: `Origine Maschera 1 di ${actorName}`, exact: true })).toBeDisabled()
  await expect(dialog.getByRole('combobox', { name: `Privilegio Maschera 1 di ${actorName}`, exact: true })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  expect(await read(page)).toEqual(pending)
  await dialog.getByRole('button', { name: `Configura Maschera di ${actorName}…`, exact: true }).click()
  const setup = page.getByRole('dialog', { name: setupTitle, exact: true })
  await setup.getByRole('combobox', { name: featureLabel, exact: true }).selectOption('0')
  await setup.getByRole('combobox', { name: baselineLabel, exact: true }).selectOption('legacy')
  await setup.getByRole('button', { name: setupApply, exact: true }).click()
  await expect(setup.getByRole('status')).toContainText('Maschera registrata')
  await setup.getByLabel('Chiudi', { exact: true }).click()
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  // Il reload separa la configurazione iniziale dalla cronologia Undo del riposo seguente.
  await page.reload()
  const before = await read(page)
  expect(before.pcs[0]).toMatchObject({ ancestry: 'Umano', stressMax: 6, hf: { shapeshifter: { feature: 0 } } })
  dialog = await openRest(page)
  await chooseMask(dialog, 'Gigante', '1')
  await dialog.getByLabel(secondMove, { exact: true }).selectOption('prepare')
  await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const applied = await read(page)
  expect(applied.pcs[0]).toMatchObject({ ancestry: 'Gigante', hpMax: 6, stressMax: 5, hope: 3, hf: { shapeshifter: { feature: 1 } } })
  completedShortRest(applied, before)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).pcs).toEqual(before.pcs)
  const undone = await read(page)
  expect(undone.fear).toBe(before.fear)
  expect(undone.pcs[1]).toEqual(before.pcs[1]); expect(undone.pcs[2]).toEqual(before.pcs[2])
  expect(undone.log).toEqual(expect.arrayContaining(applied.log))
  expect(undone.log.some((entry: { kind: string; text: string }) => entry.kind === 'note' && entry.text.startsWith('Annullato:'))).toBe(true)
})

test('la configurazione di una scheda manuale non richiede la base automatica e conserva i massimi', async ({ page }) => {
  await seed(page, { pending: true })
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    Object.assign(pcs[0], { coreRules: 'manual', hpMax: 11, stressMax: 10 })
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  await page.reload()
  const before = await read(page), dialog = await openSetup(page, 'legacy')
  await expect(dialog.getByRole('combobox', { name: baselineLabel, exact: true })).toHaveCount(0)
  await dialog.getByRole('combobox', { name: featureLabel, exact: true }).selectOption('1')
  await dialog.getByRole('button', { name: setupApply, exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText('Maschera registrata')
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMax: 11, stressMax: 10, hpMarked: 2, stressMarked: 2, hf: { shapeshifter: { feature: 1 } } })
  unchangedSetupResources(after, before)
})

test('la carta del personaggio mostra soltanto il privilegio attivo e conserva entrambi i testi originali', async ({ page }) => {
  await seed(page)
  const before = await read(page)
  await configure(page, '1')
  await page.goto('/#/pg/p/origini')
  const cards = page.getByRole('heading', { name: 'Carte del personaggio', exact: true }).locator('..').locator('..')
  await cards.getByRole('radio', { name: 'Testo', exact: true }).click()
  await expect(cards).toContainText('Secondo privilegio inventato')
  await expect(cards).not.toContainText('Primo privilegio inventato')
  expect((await read(page)).pcs[0].heritage.ancestry.features).toEqual(before.pcs[0].heritage.ancestry.features)
  await page.goto('/#/pg/p/espansioni')
  await page.getByRole('combobox', { name: 'Trasformazione', exact: true }).selectOption('')
  await page.goto('/#/pg/p/origini')
  await expect(cards).toContainText('Primo privilegio inventato')
  await expect(cards).toContainText('Secondo privilegio inventato')
})

test('il massimo PF 12 resta reversibile passando da Umano inferiore a Gigante superiore e poi inferiore', async ({ page }) => {
  await seed(page, { ancestry: 'Umano', hpMax: 12 })
  await configure(page, '1')
  const initial = await read(page)
  expect(initial.pcs[0]).toMatchObject({ ancestry: 'Umano', hpMax: 12, hpMarked: 2, hf: { shapeshifter: { feature: 1 }, coreTrackBase: { hp: 12 } } })
  let before = initial
  for (const feature of ['0', '1'] as const) {
    const dialog = await openRest(page)
    await chooseMask(dialog, 'Gigante', feature)
    await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
    const after = await read(page)
    expect(after.pcs[0]).toMatchObject({ ancestry: 'Gigante', hpMax: 12, hpMarked: 2, hope: 2, hf: { shapeshifter: { feature: Number(feature) }, coreTrackBase: { hp: 12 } } })
    completedShortRest(after, before)
    await dialog.getByLabel('Chiudi', { exact: true }).click()
    before = after
  }
  await page.reload()
  expect((await read(page)).pcs).toEqual(before.pcs)
})

test('il massimo Stress 12 resta reversibile passando a Umano superiore e poi inferiore', async ({ page }) => {
  await seed(page, { stressMax: 12 })
  await configure(page, '1')
  const initial = await read(page)
  expect(initial.pcs[0]).toMatchObject({ ancestry: 'Gigante', hpMax: 6, stressMax: 12, stressMarked: 2, hf: { coreTrackBase: { stress: 12 } } })
  let before = initial
  for (const feature of ['0', '1'] as const) {
    const dialog = await openRest(page)
    await chooseMask(dialog, 'Umano', feature)
    await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
    const after = await read(page)
    expect(after.pcs[0]).toMatchObject({ ancestry: 'Umano', stressMax: 12, stressMarked: 2, hope: 2, hf: { shapeshifter: { feature: Number(feature) }, coreTrackBase: { stress: 12 } } })
    completedShortRest(after, before)
    await dialog.getByLabel('Chiudi', { exact: true }).click()
    before = after
  }
  await page.reload()
  expect((await read(page)).pcs).toEqual(before.pcs)
})

test('un Gigante legacy al limite 12 richiede la base PF esplicita prima della prima Maschera', async ({ page }, info) => {
  await seed(page, { pending: true, hpMax: 12 })
  const before = await read(page), dialog = await openSetup(page, 'legacy')
  await dialog.getByRole('combobox', { name: featureLabel, exact: true }).selectOption('1')
  await dialog.getByRole('combobox', { name: baselineLabel, exact: true }).selectOption('legacy')
  const hpBase = dialog.getByRole('spinbutton', { name: hpBaseLabel, exact: true })
  await expect(hpBase).toHaveValue('')
  await expect(dialog.getByRole('spinbutton', { name: stressBaseLabel, exact: true })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: setupApply, exact: true })).toBeDisabled()
  expect(await read(page)).toEqual(before)
  await hpBase.fill('12')
  await expect(dialog.getByRole('button', { name: setupApply, exact: true })).toBeEnabled()
  expect(await read(page)).toEqual(before)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dialog.screenshot({ path: info.outputPath(`mutaforma-base-numerica-storica-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await dialog.getByRole('button', { name: setupApply, exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText('Maschera registrata')
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMax: 12, hpMarked: 2, stressMax: 5, stressMarked: 2, hf: { shapeshifter: { feature: 1 }, coreTrackBase: { hp: 12, stress: 5 } } })
  unchangedSetupResources(after, before)
  expect(restEntries(after)).toHaveLength(0)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await page.reload()
  expect((await read(page)).pcs).toEqual(after.pcs)
})

test('una Maschera valida con massimo storico ambiguo ripara la base senza cambiare il privilegio registrato', async ({ page }) => {
  await seed(page)
  await configure(page, '0')
  const configured = await read(page), mask = configured.pcs[0].hf.shapeshifter
  // Scheda storica: la scelta è nota, il totale saturo non registra ancora la sua base numerica.
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[0].hpMax = 12
    delete pcs[0].hf.coreTrackBase
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  await page.reload()
  const before = await read(page), dialog = await openSetup(page, 'legacy')
  const feature = dialog.getByRole('combobox', { name: featureLabel, exact: true })
  await expect(feature).toHaveValue('0')
  await expect(feature).toBeDisabled()
  await expect(dialog.getByRole('combobox', { name: baselineLabel, exact: true })).toHaveCount(0)
  const hpBase = dialog.getByRole('spinbutton', { name: hpBaseLabel, exact: true })
  await expect(hpBase).toHaveValue('')
  await expect(dialog.getByRole('spinbutton', { name: stressBaseLabel, exact: true })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: setupApply, exact: true })).toBeDisabled()
  expect(await read(page)).toEqual(before)
  await hpBase.fill('12')
  await dialog.getByRole('button', { name: setupApply, exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText('Maschera registrata')
  const repaired = await read(page)
  expect(repaired.pcs[0]).toMatchObject({ hpMax: 12, hpMarked: 2, hf: { shapeshifter: mask, coreTrackBase: { hp: 12, stress: 5 } } })
  unchangedSetupResources(repaired, before)
  expect(repaired.pcs[0].heritage).toEqual(before.pcs[0].heritage)
  expect(restEntries(repaired)).toHaveLength(0)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  const rest = await openRest(page)
  await chooseMask(rest, 'Gigante', '1')
  await rest.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMax: 12, hpMarked: 2, hf: { shapeshifter: { ancestry: mask.ancestry, feature: 1 }, coreTrackBase: { hp: 12 } } })
  completedShortRest(after, repaired)
})
