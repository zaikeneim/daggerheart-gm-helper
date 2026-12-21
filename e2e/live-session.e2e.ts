import { writeFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { liveConsole, readLiveGame, recordPcAttack, seedLiveTable } from './live-fixture.ts'

test.use({ actionTimeout: 15_000, trace: 'off' })

async function closeAction(page: Page) {
  await liveConsole(page).getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await expect(liveConsole(page)).toBeHidden()
}

/** Prova prolungata opt-in: un solo profilo sintetico, con pause narrative e controlli durante l'attesa. */
test('sessione mista prolungata: attacchi, carte, dadi fisici, ripresa e diario', async ({ page, context }, info) => {
  test.skip(!['1', 'smoke'].includes(process.env.TABLE_LONG_SESSION ?? ''), 'Eseguire con TABLE_LONG_SESSION=1 per la sessione di venti minuti; smoke verifica soltanto la sequenza.')
  const beatMs = process.env.TABLE_LONG_SESSION === 'smoke' ? 1000 : 20 * 60_000 / 28
  test.setTimeout(beatMs === 1000 ? 90_000 : 23 * 60_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await seedLiveTable(page, true)
  await page.evaluate(() => {
    const pcs = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)
    pcs[0].domainCards = [{ id: 'session-card', card: { id: 'session-card-source', name: 'Carta della sessione sintetica', domain: 'Grace', level: 1, type: 'Ability', recallCost: 0, text: 'Una conseguenza narrativa inventata da concordare al tavolo.', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 }]
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify(pcs))
    const combat = JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!)
    combat.environment = { id: 'session-environment', name: 'Ambiente della sessione sintetica', tier: 1, type: 'Event', description: '', impulses: '', difficulty: 12, potentialAdversaries: '', source: 'custom', features: [{ kind: 'Action', name: 'Mossa della sessione sintetica', text: 'Avanza soltanto il conto scelto dal GM.' }] }
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify(combat))
    const countdowns = JSON.parse(localStorage.getItem('daggerheart-gm-helper:countdowns')!)
    localStorage.setItem('daggerheart-gm-helper:countdowns', JSON.stringify(countdowns.map((entry: object) => ({ longTerm: false, triggeredTimes: 0, ...entry }))))
  })
  await page.reload()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Performance.enable')
  const started = Date.now()
  const beats: { cycle: number; scenario: string; elapsedMs: number; metrics: Record<string, number> }[] = []
  for (let cycle = 0; cycle < 4; cycle++) {
    const scenarios: [string, () => Promise<void>][] = [
      ['Attacco PG e ricevuta dopo reload', async () => {
        const console = await recordPcAttack(page)
        await console.getByLabel('Danno totale già tirato al tavolo', { exact: true }).fill('1')
        await console.getByRole('button', { name: 'Registra danni 1', exact: true }).click()
        const before = await readLiveGame(page)
        await console.getByRole('button', { name: 'Applica a Nemico sintetico 1', exact: true }).click()
        expect((await readLiveGame(page)).combat.adversaries[0].hpMarked).toBe(before.combat.adversaries[0].hpMarked + 1)
        await page.reload()
        await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
        await expect(page.getByRole('button', { name: 'Applicato a Nemico sintetico 1', exact: true })).toBeDisabled()
        await closeAction(page)
      }],
      ['Attacco nemico e difese inline', async () => {
        const row = page.getByRole('region', { name: 'Attori al tavolo' }).getByRole('listitem').filter({ has: page.getByRole('button', { name: new RegExp(`^Nemico sintetico ${cycle + 5} `) }) })
        await row.getByRole('button', { name: 'Attacca', exact: true }).click()
        const console = liveConsole(page)
        await console.getByLabel('Bersaglio', { exact: true }).selectOption(`live-p${cycle}`)
        await console.getByLabel('Dado attacco tirato al tavolo').check()
        await console.getByLabel('Dado attacco', { exact: true }).fill('18')
        await console.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
        await console.getByLabel('Danno totale già tirato al tavolo', { exact: true }).fill('1')
        await console.getByRole('button', { name: 'Registra danni 1', exact: true }).click()
        await console.getByRole('button', { name: `Applica a PG sintetico ${cycle + 1}`, exact: true }).click()
        await console.getByRole('region', { name: `Danni a PG sintetico ${cycle + 1}`, exact: true }).getByRole('button', { name: 'Applica', exact: true }).click()
        await expect(console.getByRole('button', { name: `Applicato a PG sintetico ${cycle + 1}`, exact: true })).toBeDisabled()
        await closeAction(page)
      }],
      ['Dadi fisici e cambio famiglia senza spese implicite', async () => {
        await page.getByRole('navigation', { name: 'Modalità del tavolo' }).getByRole('button', { name: 'Tiro libero', exact: true }).click()
        const console = liveConsole(page), before = await readLiveGame(page)
        await console.getByRole('button', { name: 'd20 (GM)', exact: true }).click()
        await console.getByRole('checkbox', { name: 'Dadi tirati al tavolo', exact: true }).check()
        await console.getByLabel('Risultato fisico', { exact: true }).fill('18')
        await console.getByRole('button', { name: 'Tira d20', exact: true }).click()
        await console.getByRole('button', { name: 'Fato', exact: true }).click()
        await console.getByLabel('Risultato fisico', { exact: true }).filter({ visible: true }).fill('6')
        await console.getByRole('button', { name: 'Dado Speranza', exact: true }).click()
        await console.getByRole('button', { name: 'd20 (GM)', exact: true }).click()
        await expect(console.locator('.dice-result .total').filter({ visible: true })).toHaveText('18')
        const after = await readLiveGame(page)
        expect(after.pcs).toEqual(before.pcs)
        expect(after.fear).toBe(before.fear)
        await closeAction(page)
      }],
      ['Carta, sospensione e cambio scena', async () => {
        await page.getByRole('button', { name: /^PG sintetico 1 PF/ }).click()
        await page.getByRole('region', { name: 'Dettagli attore' }).getByRole('button', { name: 'Carta della sessione sintetica', exact: true }).click()
        await expect(liveConsole(page)).toContainText('Una conseguenza narrativa inventata')
        await liveConsole(page).getByRole('button', { name: 'Sospendi azione', exact: true }).first().click()
        await page.getByRole('navigation', { name: 'Modalità del tavolo' }).getByRole('button', { name: 'Scena', exact: true }).click()
        await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
        await expect(liveConsole(page)).toContainText('Una conseguenza narrativa inventata')
        const before = await readLiveGame(page)
        await liveConsole(page).getByText('Risolvi al tavolo', { exact: true }).click()
        await liveConsole(page).getByRole('button', { name: 'Conferma capacità risolta al tavolo', exact: true }).click()
        await expect(liveConsole(page).getByRole('status')).toContainText('Carta della sessione sintetica')
        expect((await readLiveGame(page)).pcs).toEqual(before.pcs)
        await closeAction(page)
      }],
      ['Richiesta di reazione e tiro fisico senza spese ordinarie', async () => {
        await page.getByRole('navigation', { name: 'Modalità del tavolo' }).getByRole('button', { name: 'Richiesta di tiro', exact: true }).click()
        const console = liveConsole(page)
        await console.getByRole('combobox', { name: 'Chi tira', exact: true }).selectOption(`live-p${cycle}`)
        await console.getByRole('checkbox', { name: 'Tiro di reazione', exact: true }).check()
        const before = await readLiveGame(page)
        await console.getByRole('button', { name: 'Mostra la richiesta', exact: true }).click()
        await console.getByRole('checkbox', { name: 'Dadi tirati al tavolo', exact: true }).check()
        await console.getByRole('spinbutton', { name: 'Dado Speranza', exact: true }).fill('10')
        await console.getByRole('spinbutton', { name: 'Dado Paura', exact: true }).fill('3')
        await console.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
        const after = await readLiveGame(page)
        expect(after.fear).toBe(before.fear)
        expect(after.pcs[cycle].hope).toBe(before.pcs[cycle].hope)
        expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:playerScreen')!).rollRequest ?? null)).toBeNull()
        await closeAction(page)
      }],
      ['Mossa ambientale e conto, una sola conseguenza esplicita', async () => {
        await page.getByRole('navigation', { name: 'Modalità del tavolo' }).getByRole('button', { name: 'Scontro', exact: true }).click()
        const tools = page.getByText('Ambiente e strumenti dello scontro', { exact: true })
        if (!await tools.evaluate((element) => (element.parentElement as HTMLDetailsElement).open)) await tools.click()
        await page.getByRole('region', { name: 'Ambiente Ambiente della sessione sintetica', exact: true }).getByRole('button', { name: 'Usa mossa', exact: true }).click()
        const console = liveConsole(page)
        await console.getByRole('combobox', { name: 'Conto collegato', exact: true }).selectOption('synthetic-clock-0')
        await console.getByRole('checkbox', { name: 'Confermo l’innesco, i destinatari e tutte le conseguenze selezionate.', exact: true }).check()
        await console.getByRole('button', { name: 'Applica mossa e costo insieme', exact: true }).click()
        await expect(console.getByRole('status')).toContainText('Mossa ambientale applicata: Mossa della sessione sintetica')
        expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:countdowns')!)[0].current)).toBe(5 - cycle)
        await closeAction(page)
      }],
      ['Diario e ritorno allo scontro', async () => {
        const events = page.locator('.table-events')
        if (!await events.evaluate((element) => (element as HTMLDetailsElement).open)) await events.locator(':scope > summary').click()
        await page.getByLabel('Nota al tavolo', { exact: true }).fill(`Scena sintetica ${cycle + 1}: conseguenza concordata.`)
        await page.getByRole('button', { name: 'Aggiungi al diario', exact: true }).click()
        await page.getByRole('navigation', { name: 'Modalità del tavolo' }).getByRole('button', { name: 'Scontro', exact: true }).click()
        await page.getByRole('button', { name: 'Attori al tavolo', exact: true }).click()
        expect((await readLiveGame(page)).log[0].text).toBe(`Scena sintetica ${cycle + 1}: conseguenza concordata.`)
      }],
    ]
    for (const [scenario, run] of scenarios) {
      await run()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      const state = await readLiveGame(page)
      const countdowns = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:countdowns')!))
      const deadline = started + (beats.length + 1) * beatMs
      // Questi intervalli simulano la narrazione al tavolo; non sostituiscono attese per elementi della pagina.
      while (Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(20_000, deadline - Date.now())))
        expect(await readLiveGame(page)).toEqual(state)
        expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:countdowns')!))).toEqual(countdowns)
      }
      expect(errors).toEqual([])
      const sample = await cdp.send('Performance.getMetrics')
      const metrics = Object.fromEntries(sample.metrics.filter((metric) => ['JSHeapUsedSize', 'JSHeapTotalSize', 'Nodes', 'Documents', 'LayoutDuration', 'RecalcStyleDuration', 'TaskDuration'].includes(metric.name)).map((metric) => [metric.name, metric.value]))
      beats.push({ cycle: cycle + 1, scenario, elapsedMs: Date.now() - started, metrics })
      console.log(JSON.stringify(beats.at(-1)))
    }
  }
  const elapsedMs = Date.now() - started
  expect(elapsedMs).toBeGreaterThanOrEqual(28 * beatMs)
  await writeFile(info.outputPath('session.json'), JSON.stringify({ fixture: '6 PG / 20 nemici / 8 conti / 200 eventi', elapsedMs, beats, errors }, null, 2))
  await page.screenshot({ path: info.outputPath('session-final.png'), fullPage: true })
})
