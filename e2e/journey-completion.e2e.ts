import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'

test.setTimeout(90_000)

const members = ['Ada inventata', 'Bruno inventato'] as const
const experiences = ['Cartografa delle maree', 'Custode dei sentieri'] as const

async function seed(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const prefix = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(prefix + 'pcs')!)[0]
    const pcs = ['Ada inventata', 'Bruno inventato'].map((name, index) => ({
      ...base, id: index ? 'bruno' : 'ada', name, classId: 'warrior', subclass: 'Chiamata del Coraggio', subclassStage: 'foundation', coreRules: 'manual',
      level: 1, proficiency: 1, hpMax: 6, hpMarked: 2, stressMax: 6, stressMarked: 1, hope: 3, scars: 0, dead: false, unconscious: false,
      traits: { agility: 1, strength: 2, finesse: 0, instinct: 0, presence: 0, knowledge: -1 },
      experiences: [{ name: 'Viaggiatore', bonus: 2 }, { name: 'Esploratore', bonus: 2 }],
      advancements: [], markedTraits: [], domainCards: [], pendingDomainChoices: [], effects: [], resources: [], classState: {}, hf: {},
      beastform: null, companion: null, multiclass: undefined, primaryWeapon: null, secondaryWeapon: null, armor: null, inventoryWeapons: [],
      notes: `GM_ONLY accordi privati di ${name}`,
    }))
    const campaign = { ...JSON.parse(localStorage.getItem(prefix + 'campaign')!), adventures: [], notes: 'GM_ONLY preparazione del viaggio', journeyEchoes: undefined,
      frame: { id: 'imp~hf~frame-il-cammino-verso-l-orizzonte', name: 'Viaggio inventato', tagline: '', designers: '', complexity: 4, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'custom' },
      trackers: [{ id: 'endurance', name: 'Resistenza in viaggio', value: 0, min: 0, max: 6, perPc: true, pcValues: { ada: 6, bruno: 6 }, note: '', sessionReset: 'none', rule: 'endurance' }],
    }
    const playerScreen = { ...JSON.parse(localStorage.getItem(prefix + 'playerScreen')!), blackout: false, sceneTitle: 'Campo pubblico', sceneText: 'Il gruppo si prepara al viaggio.', image: 'none' }
    const settings = { ...JSON.parse(localStorage.getItem(prefix + 'settings')!), hideHopeFear: false }
    for (const [key, value] of Object.entries({ pcs, campaign, playerScreen, settings, fear: 2, log: [], lastRoll: null, combat: null, countdowns: [], domainCards: [] })) localStorage.setItem(prefix + key, JSON.stringify(value))
  })
  await page.goto('/#/campagna/strumenti')
  await page.reload()
}

const saved = (page: Page) => page.evaluate(() => {
  const read = (key: string) => JSON.parse(localStorage.getItem('daggerheart-gm-helper:' + key)!)
  return { pcs: read('pcs'), campaign: read('campaign'), fear: read('fear'), log: read('log'), lastRoll: read('lastRoll'), combat: read('combat'), countdowns: read('countdowns') }
})
type Snapshot = Awaited<ReturnType<typeof saved>>
const physicalState = (state: Snapshot) => ({ pcs: state.pcs, campaign: state.campaign, fear: state.fear, lastRoll: state.lastRoll, combat: state.combat, countdowns: state.countdowns })

async function watchRandom(page: Page) {
  await page.evaluate(() => {
    const probe = window as Window & { journeyRandom?: () => number; journeyRandomCalls?: number }
    probe.journeyRandom = Math.random; probe.journeyRandomCalls = 0
    Math.random = () => { probe.journeyRandomCalls!++; return 0.5 }
  })
}
const stopRandom = (page: Page) => page.evaluate(() => {
  const probe = window as Window & { journeyRandom?: () => number; journeyRandomCalls?: number }
  if (probe.journeyRandom) Math.random = probe.journeyRandom
  return probe.journeyRandomCalls
})

async function encounter(page: Page) {
  await page.getByRole('button', { name: 'Controlla incontro nell’esagono', exact: true }).click()
  return page.getByRole('dialog', { name: 'Incontro · nuovo esagono', exact: true })
}
const enterHex = (dialog: Locator) => dialog.getByRole('checkbox', { name: 'Confermo l’ingresso in un nuovo esagono, non ancora risolto', exact: true }).check()
async function physicalEncounter(dialog: Locator, path: 'land' | 'river-downstream' | 'river-upstream' | 'ocean', terrain: number, values: number[], weather?: number) {
  await dialog.getByRole('combobox', { name: 'Valore del terreno', exact: true }).selectOption(String(terrain))
  await dialog.getByRole('combobox', { name: 'Percorso nell’esagono', exact: true }).selectOption(path)
  if (path.startsWith('river-')) {
    await dialog.getByRole('checkbox', { name: 'Confermo un passaggio in barca.', exact: true }).check()
    await dialog.getByRole('checkbox', { name: 'Il GM conferma che questo corso d’acqua sia navigabile.', exact: true }).check()
  }
  if (path === 'ocean') {
    await dialog.getByRole('checkbox', { name: 'Confermo un passaggio su una nave.', exact: true }).check()
    await dialog.getByRole('checkbox', { name: 'Inserisci il d4 meteorologico del tavolo', exact: true }).check()
    await dialog.getByRole('spinbutton', { name: 'Dado meteorologico', exact: true }).fill(String(weather))
  }
  await dialog.getByRole('checkbox', { name: 'Usa risultati fisici per il controllo', exact: true }).check()
  await expect(dialog.getByRole('spinbutton', { name: /^Risultato incontro / })).toHaveCount(values.length)
  for (const [index, value] of values.entries()) await dialog.getByRole('spinbutton', { name: `Risultato incontro ${index + 1}`, exact: true }).fill(String(value))
  await enterHex(dialog)
}
const prepareEncounter = (dialog: Locator) => dialog.getByRole('button', { name: 'Tira il controllo incontro', exact: true }).click()
const commitEncounter = (dialog: Locator) => dialog.getByRole('button', { name: 'Registra esito una volta', exact: true }).click()
const closeDialog = (dialog: Locator) => dialog.getByLabel('Chiudi', { exact: true }).click()

async function initializeEchoes(page: Page) {
  await page.getByRole('button', { name: 'Registra Echi già posseduti…', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Echi già posseduti dal gruppo', exact: true })
  await dialog.getByRole('checkbox', { name: 'Il GM conferma gli Echi già posseduti e i livelli attuali del gruppo.', exact: true }).check()
  await dialog.getByRole('button', { name: 'Registra lo storico senza modificare i PG', exact: true }).click()
  await expect(dialog).toBeHidden()
}
async function newEcho(page: Page) {
  await page.getByRole('button', { name: 'Raccogli una nuova Eco…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Nuova Eco e avanzamento del gruppo', exact: true })
}
async function planLevel(page: Page, name: typeof members[number], experience: string) {
  const echo = page.getByRole('dialog', { name: 'Nuova Eco e avanzamento del gruppo', exact: true })
  await echo.getByRole('button', { name: `Prepara avanzamento · ${name}`, exact: true }).click()
  const level = page.getByRole('dialog', { name: `${name}: livello 1 → 2`, exact: true })
  await level.getByRole('textbox', { name: 'Nuova Esperienza', exact: true }).fill(experience)
  await level.getByRole('checkbox', { name: /^\+1 casella Punti Ferita/ }).check()
  await level.getByRole('checkbox', { name: /^\+1 casella Stress/ }).check()
  await level.getByRole('checkbox', { name: 'Scegli più tardi le carte mancanti (registra scelte pendenti nella scheda)', exact: true }).check()
  await level.getByRole('button', { name: 'Conserva scelte per il livello 2', exact: true }).click()
  await expect(echo).toBeVisible()
}
async function collectEcho(page: Page) {
  const before = await saved(page), dialog = await newEcho(page)
  await dialog.getByRole('textbox', { name: 'Nome della nuova Eco', exact: true }).fill('GM_ONLY Eco della marea')
  await dialog.getByRole('textbox', { name: 'Santuario della nuova Eco', exact: true }).fill('GM_ONLY Santuario sommerso')
  const apply = dialog.getByRole('button', { name: 'Applica Eco e avanzamenti insieme', exact: true })
  await expect(apply).toBeDisabled()
  for (const [index, member] of members.entries()) {
    await planLevel(page, member, experiences[index])
    expect(await saved(page)).toEqual(before)
  }
  await expect(apply).toBeDisabled()
  await dialog.getByRole('checkbox', { name: 'Il GM conferma una nuova Eco raccolta in questo santuario e gli avanzamenti di tutto il gruppo.', exact: true }).check()
  await apply.click()
  await expect(dialog).toBeHidden()
  await expect.poll(async () => (await saved(page)).pcs.map((pc: { level: number }) => pc.level)).toEqual([2, 2])
  return saved(page)
}

const errors = new WeakMap<BrowserContext, string[]>()
test.beforeEach(({ page, context }) => {
  const messages: string[] = []; errors.set(context, messages)
  page.on('pageerror', (error) => messages.push(error.message))
  context.on('page', (other) => other.on('pageerror', (error) => messages.push(error.message)))
})
test.afterEach(({ context }) => expect(errors.get(context)).toEqual([]))

test('fiume a valle: barca e navigabilità, zero dadi e giorni, 1 Paura confermata e Undo', async ({ page }) => {
  await seed(page)
  const before = await saved(page), dialog = await encounter(page)
  await physicalEncounter(dialog, 'river-downstream', 1, [])
  await expect(dialog).toContainText('Terreno effettivo per gli incontri: 0. Durata: 0 giorni')
  await dialog.getByRole('checkbox', { name: 'Confermo un passaggio in barca.', exact: true }).uncheck()
  await enterHex(dialog); await watchRandom(page); await prepareEncounter(dialog)
  await expect(dialog.getByRole('alert')).toContainText('barca')
  expect(await saved(page)).toEqual(before)
  await dialog.getByRole('checkbox', { name: 'Confermo un passaggio in barca.', exact: true }).check()
  await dialog.getByRole('checkbox', { name: 'Il GM conferma che questo corso d’acqua sia navigabile.', exact: true }).uncheck()
  await enterHex(dialog); await prepareEncounter(dialog)
  await expect(dialog.getByRole('alert')).toContainText('navigabile')
  await dialog.getByRole('checkbox', { name: 'Il GM conferma che questo corso d’acqua sia navigabile.', exact: true }).check()
  await enterHex(dialog); await prepareEncounter(dialog)
  await expect(dialog.getByRole('status')).toContainText('0d6: . Nessun 1')
  expect(await stopRandom(page)).toBe(0); expect(await saved(page)).toEqual(before)
  await dialog.getByRole('checkbox', { name: 'Avvia comunque un incontro pagando 1 Paura', exact: true }).check()
  await expect(dialog.getByRole('button', { name: 'Registra esito una volta', exact: true })).toBeDisabled()
  await dialog.getByRole('checkbox', { name: 'Confermo la spesa di 1 Paura per questo esagono', exact: true }).check()
  await commitEncounter(dialog)
  const after = await saved(page)
  expect(after.fear).toBe(1); expect(after.log[0].text).toContain('0 giorni'); expect(after.log[0].text).toContain('seguendo la corrente')
  expect(after.pcs).toEqual(before.pcs); expect(after.campaign).toEqual(before.campaign); expect(after.lastRoll).toBeNull()
  await closeDialog(dialog); await page.keyboard.press('Control+z')
  await expect.poll(async () => physicalState(await saved(page))).toEqual(physicalState(before))
  expect((await saved(page)).log.some((entry: { id: string }) => entry.id === after.log[0].id)).toBe(true)
  await page.reload(); expect(physicalState(await saved(page))).toEqual(physicalState(before))
})

test('fiume a monte e terra: giorni separati dal numero dei dadi incontro, senza Resistenza automatica', async ({ page }) => {
  await seed(page)
  const before = await saved(page)
  let dialog = await encounter(page)
  await physicalEncounter(dialog, 'river-upstream', 3, [2, 3, 4])
  await expect(dialog).toContainText('Terreno effettivo per gli incontri: 3. Durata: 4 giorni')
  await watchRandom(page); await prepareEncounter(dialog)
  await expect(dialog.getByRole('status')).toContainText('3d6: 2, 3, 4')
  expect(await stopRandom(page)).toBe(0)
  await commitEncounter(dialog)
  expect((await saved(page)).log[0].text).toContain('risalendo la corrente: terreno 3, 4 giorni')
  expect(physicalState(await saved(page))).toEqual(physicalState(before))
  await closeDialog(dialog)
  dialog = await encounter(page); await physicalEncounter(dialog, 'land', 2, [2, 3]); await prepareEncounter(dialog); await commitEncounter(dialog)
  expect((await saved(page)).log[0].text).toContain('terra: 2 giorni')
  expect(physicalState(await saved(page))).toEqual(physicalState(before))
})

test('oceano: nave obbligatoria, d4 meteorologico fisico e dadi incontro conservati nel journal', async ({ page }) => {
  await seed(page)
  const before = await saved(page), dialog = await encounter(page)
  await physicalEncounter(dialog, 'ocean', 2, [2, 3], 4)
  await dialog.getByRole('checkbox', { name: 'Confermo un passaggio su una nave.', exact: true }).uncheck()
  await enterHex(dialog); await watchRandom(page); await prepareEncounter(dialog)
  await expect(dialog.getByRole('alert')).toContainText('nave'); expect(await saved(page)).toEqual(before)
  await dialog.getByRole('checkbox', { name: 'Confermo un passaggio su una nave.', exact: true }).check()
  await enterHex(dialog); await prepareEncounter(dialog)
  await expect(dialog.getByRole('status')).toContainText('2d6: 2, 3')
  await expect(dialog).toContainText('d4 meteorologico 4, 4 giorni')
  expect(await stopRandom(page)).toBe(0); expect(await saved(page)).toEqual(before)
  await commitEncounter(dialog)
  const after = await saved(page)
  expect(after.log[0].text).toContain('d4 meteorologico 4, 4 giorni')
  expect(physicalState(after)).toEqual(physicalState(before))
  await page.reload(); expect((await saved(page)).log[0]).toEqual(after.log[0])
})

test('frame o Paura salvati altrove bloccano il viaggio prima di meteo, incontri e costi', async ({ page }) => {
  for (const field of ['frame', 'fear'] as const) await test.step(field, async () => {
    await seed(page)
    const dialog = await encounter(page)
    await dialog.getByRole('combobox', { name: 'Valore del terreno', exact: true }).selectOption('2')
    await dialog.getByRole('combobox', { name: 'Percorso nell’esagono', exact: true }).selectOption('ocean')
    await dialog.getByRole('checkbox', { name: 'Confermo un passaggio su una nave.', exact: true }).check()
    await enterHex(dialog)
    await page.evaluate((changed) => {
      const prefix = 'daggerheart-gm-helper:'
      if (changed === 'frame') { const campaign = JSON.parse(localStorage.getItem(prefix + 'campaign')!); campaign.frame = null; localStorage.setItem(prefix + 'campaign', JSON.stringify(campaign)) }
      else localStorage.setItem(prefix + 'fear', '5')
    }, field)
    const concurrent = await saved(page)
    await watchRandom(page); await prepareEncounter(dialog)
    await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato')
    expect(await stopRandom(page)).toBe(0); expect(await saved(page)).toEqual(concurrent)
  })
})

test('Eco iniziale: consenso storico, Undo senza avanzamenti e piani annullati senza modifiche', async ({ page }) => {
  await seed(page)
  const before = await saved(page)
  await page.getByRole('button', { name: 'Registra Echi già posseduti…', exact: true }).click()
  let dialog = page.getByRole('dialog', { name: 'Echi già posseduti dal gruppo', exact: true })
  await expect(dialog.getByRole('textbox', { name: 'Nome Eco già posseduta 1', exact: true })).toHaveValue('Eco iniziale')
  await expect(dialog.getByRole('button', { name: 'Registra lo storico senza modificare i PG', exact: true })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await saved(page)).toEqual(before)
  await initializeEchoes(page)
  expect((await saved(page)).campaign.journeyEchoes.echoes).toHaveLength(1)
  expect((await saved(page)).pcs).toEqual(before.pcs)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await saved(page)).campaign.journeyEchoes).toBeUndefined()
  expect((await saved(page)).pcs).toEqual(before.pcs)
  await page.reload(); expect((await saved(page)).campaign.journeyEchoes).toBeUndefined()
  await initializeEchoes(page)
  const initialized = await saved(page)
  dialog = await newEcho(page)
  await dialog.getByRole('textbox', { name: 'Nome della nuova Eco', exact: true }).fill('Eco non confermata')
  await dialog.getByRole('textbox', { name: 'Santuario della nuova Eco', exact: true }).fill('Santuario non confermato')
  await planLevel(page, members[0], experiences[0])
  expect(await saved(page)).toEqual(initialized)
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await saved(page)).toEqual(initialized)
})

test('nuova Eco: scelte vere di due PG atomiche, Undo, reload e privacy a 1280/1600/1920', async ({ page, context }, info) => {
  await seed(page); await initializeEchoes(page)
  const before = await saved(page), after = await collectEcho(page)
  expect(after.campaign.journeyEchoes.echoes).toHaveLength(2)
  expect(after.campaign.journeyEchoes.echoes[1]).toMatchObject({ name: 'GM_ONLY Eco della marea', sanctuary: 'GM_ONLY Santuario sommerso' })
  for (const [index, pc] of after.pcs.entries()) {
    expect(pc).toMatchObject({ level: 2, hpMax: before.pcs[index].hpMax + 1, stressMax: before.pcs[index].stressMax + 1, proficiency: before.pcs[index].proficiency + 1, hpMarked: before.pcs[index].hpMarked, stressMarked: before.pcs[index].stressMarked, hope: before.pcs[index].hope })
    expect(pc.advancements).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'hp', tier: 2 }), expect.objectContaining({ id: 'stress', tier: 2 })]))
    expect(pc.experiences).toContainEqual({ name: experiences[index], bonus: 2 })
    expect(pc.pendingDomainChoices.length).toBeGreaterThan(0)
  }
  await page.keyboard.press('Control+z')
  await expect.poll(async () => physicalState(await saved(page))).toEqual(physicalState(before))
  const committed = await collectEcho(page)
  await page.reload(); expect(physicalState(await saved(page))).toEqual(physicalState(committed))
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  for (const width of [1280, 1600, 1920]) await test.step(`${width}px`, async () => {
    await page.setViewportSize({ width, height: 1000 }); await players.setViewportSize({ width, height: 1000 })
    await expect(page.getByRole('region', { name: 'Echi dell’Anima', exact: true })).toContainText('2/10 Echi')
    await expect(players.getByRole('heading', { name: 'Campo pubblico', exact: true })).toBeVisible()
    await expect(players.locator('body')).not.toContainText('GM_ONLY')
    await expect(players.locator('body')).not.toContainText('Eco dell’Anima:')
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
    expect(await players.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
    await page.screenshot({ path: info.outputPath(`echi-${width}.png`) })
    await players.screenshot({ path: info.outputPath(`echi-pubblico-${width}.png`) })
  })
})

test('Individuare Echi usa una mossa propria senza dadi; riposo lungo richiede ancora il santuario', async ({ page }) => {
  await seed(page); await page.goto('/#/sessione')
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  let dialog = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await dialog.getByRole('button', { name: 'Riposo breve (1 giorno)', exact: true }).click()
  for (const member of members) for (const slot of ['Prima', 'Seconda']) await dialog.getByRole('combobox', { name: `${slot} mossa di ${member}`, exact: true }).selectOption('none')
  await dialog.getByRole('combobox', { name: `Prima mossa di ${members[0]}`, exact: true }).selectOption('locateEcho')
  await expect(dialog).toContainText('I Cercatori vicini possono apprendere')
  const before = await saved(page)
  await watchRandom(page); await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('direzione')
  expect(await stopRandom(page)).toBe(0); expect(await saved(page)).toEqual(before)
  await dialog.getByRole('combobox', { name: `Direzione Eco mossa 1 di ${members[0]}`, exact: true }).selectOption('NE')
  await dialog.getByRole('checkbox', { name: 'Il GM conferma che questa direzione conduce al santuario più vicino con un’Eco ancora presente.', exact: true }).check()
  await watchRandom(page); await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  // Il riposo conserva il suo d4 Paura ordinario; la mossa non aggiunge dadi. Il commit crea anche ID per diario e Undo.
  await stopRandom(page)
  const after = await saved(page)
  expect(after.log.some((entry: { text: string }) => entry.text.includes('santuario più vicino con un’Eco verso NE') && entry.text.includes('una mossa di Interludio') && entry.text.includes('Cercatori'))).toBe(true)
  for (const [index, pc] of after.pcs.entries()) expect(pc).toMatchObject({ hpMarked: before.pcs[index].hpMarked, stressMarked: before.pcs[index].stressMarked, hope: before.pcs[index].hope })
  expect(after.fear).toBe(Math.min(12, before.fear + 3)); expect(after.lastRoll).toEqual(before.lastRoll)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  dialog = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await dialog.getByRole('button', { name: 'Riposo lungo (diversi giorni, santuario)', exact: true }).click()
  const beforeLong = await saved(page)
  await watchRandom(page); await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('santuario')
  expect(await stopRandom(page)).toBe(0); expect(await saved(page)).toEqual(beforeLong)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
})
