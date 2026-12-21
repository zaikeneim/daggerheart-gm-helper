import { writeFile } from 'node:fs/promises'
import { expect, test, type Locator } from '@playwright/test'
import { liveConsole, readLiveGame, seedLiveTable } from './live-fixture.ts'

test.use({ trace: 'off' })

/** Stesso click programmato e doppio animation frame della misura Paura; non è INP di campo. */
async function clickFeedback(control: Locator) {
  return control.evaluate(async (element) => {
    const start = performance.now()
    if (!(element instanceof HTMLElement)) throw new Error('Controllo non valido')
    element.click()
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return performance.now() - start
  })
}

test('profilo warm del ciclo operativo con attore, risorse, carta, tiro, danno e ripresa', async ({ page }, info) => {
  test.skip(process.env.TABLE_WORKFLOW_PROFILE !== '1', 'Eseguire isolatamente con TABLE_WORKFLOW_PROFILE=1.')
  test.setTimeout(180_000)
  await seedLiveTable(page, true)
  await page.evaluate(() => {
    const pcs = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)
    pcs[0].domainCards = [{ id: 'perf-card', card: { id: 'perf-card-source', name: 'Carta del profilo sintetico', domain: 'Grace', level: 1, type: 'Ability', recallCost: 0, text: 'Una capacità narrativa inventata.', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 }]
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify(pcs))
  })
  await page.reload()
  const samples: Record<string, number[]> = {}
  const closeAction = async () => {
    await liveConsole(page).getByRole('button', { name: 'Chiudi azione', exact: true }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  }
  const firstRow = page.getByRole('region', { name: 'Attori al tavolo' }).getByRole('listitem').filter({ has: page.getByRole('button', { name: /^PG sintetico 1 / }) })
  for (let iteration = 0; iteration < 13; iteration++) {
    const measure = async (name: string, control: Locator) => {
      const duration = await clickFeedback(control)
      if (iteration) (samples[name] ??= []).push(duration)
    }
    await measure('Paura +1', page.getByRole('button', { name: 'Guadagna Paura', exact: true }))
    await page.getByRole('button', { name: 'Spendi Paura', exact: true }).click()
    await page.getByRole('button', { name: /^PG sintetico 2 PF/ }).click()
    await page.getByRole('button', { name: 'Attori al tavolo', exact: true }).click()
    await measure('Selezione attore', page.getByRole('button', { name: /^PG sintetico 1 PF/ }))
    const details = page.getByRole('region', { name: 'Dettagli attore' })
    await measure('PF +1', details.getByRole('button', { name: 'PF 1', exact: true }))
    await details.getByRole('button', { name: 'PF 1', exact: true }).click()
    expect((await readLiveGame(page)).pcs[0].hpMarked).toBe(0)
    await measure('Apri carta', details.getByRole('button', { name: 'Carta del profilo sintetico', exact: true }))
    await expect(liveConsole(page)).toContainText('Una capacità narrativa inventata.')
    await closeAction()
    await page.getByRole('button', { name: 'Attori al tavolo', exact: true }).click()
    await measure('Avvia attacco', firstRow.getByRole('button', { name: 'Attacca', exact: true }))
    const console = liveConsole(page)
    await console.getByLabel('Bersaglio dell’attacco', { exact: true }).selectOption('live-a0')
    await page.evaluate(() => { let calls = 0; Math.random = () => [0.8, 0.2, 0.4][calls++ % 3] })
    await measure('Registra risultato digitale', console.getByRole('button', { name: 'Tira i Dadi della Dualità', exact: true }))
    await measure('Tira danni', console.getByRole('button', { name: /^Tira danni / }))
    await measure('Applica danni', console.getByRole('button', { name: 'Applica a Nemico sintetico 1', exact: true }))
    expect((await readLiveGame(page)).combat.adversaries[0].hpMarked).toBeGreaterThan(0)
    await page.keyboard.press('Control+z')
    expect((await readLiveGame(page)).combat.adversaries[0].hpMarked).toBe(0)
    await measure('Sospendi console', console.getByRole('button', { name: 'Sospendi azione', exact: true }).first())
    await measure('Riprendi console', page.getByRole('button', { name: 'Riprendi azione', exact: true }))
    await measure('Cambia scena', page.getByRole('navigation', { name: 'Modalità del tavolo' }).getByRole('button', { name: 'Scena', exact: true }))
    await page.getByRole('navigation', { name: 'Modalità del tavolo' }).getByRole('button', { name: 'Scontro', exact: true }).click()
    await measure('Chiudi console', console.getByRole('button', { name: 'Chiudi azione', exact: true }))
    await page.getByRole('alertdialog').getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  }
  const summary = Object.fromEntries(Object.entries(samples).map(([name, values]) => [name, { samples: values, p95: [...values].sort((a, b) => a - b)[Math.ceil(values.length * .95) - 1] }]))
  await writeFile(info.outputPath('workflow-performance.json'), JSON.stringify({ fixture: '6 PG / 20 nemici / 8 conti / 200 eventi', warmupIterations: 1, iterations: 12, summary }, null, 2))
  console.log(JSON.stringify(Object.fromEntries(Object.entries(summary).map(([name, result]) => [name, result.p95]))))
  for (const result of Object.values(summary)) expect(result.p95).toBeLessThan(200)
})
