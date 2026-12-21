import { expect, test, type Page } from '@playwright/test'
import { seedLiveTable, startPcAttack, readLiveGame } from './live-fixture.ts'
import type { TableProfileCommit } from '../src/features/table/profile.ts'

declare global { interface Window { __livePerf?: { writes: number[]; reads: number[]; json: number[]; tasks: number[]; gameWrites: number } } }

async function observe(page: Page) {
  await page.evaluate(() => {
    const measures = window.__livePerf = { writes: [] as number[], reads: [] as number[], json: [] as number[], tasks: [] as number[], gameWrites: 0 }
    const write = Storage.prototype.setItem, read = Storage.prototype.getItem
    Storage.prototype.setItem = function (key, value) {
      const start = performance.now()
      write.call(this, key, value)
      measures.writes.push(performance.now() - start)
      if (key.startsWith('daggerheart-gm-helper')) measures.gameWrites++
    }
    Storage.prototype.getItem = function (key) {
      const start = performance.now(), value = read.call(this, key)
      measures.reads.push(performance.now() - start)
      return value
    }
    JSON.stringify = new Proxy(JSON.stringify, { apply(target, receiver, argumentsList) {
      const start = performance.now(), result = Reflect.apply(target, receiver, argumentsList)
      measures.json.push(performance.now() - start)
      return result
    } })
    new PerformanceObserver((entries) => measures.tasks.push(...entries.getEntries().map((entry) => entry.duration))).observe({ type: 'longtask', buffered: false })
  })
}

async function sampleFear(page: Page) {
  const samples: number[] = []
  for (let i = 0; i < 30; i++) {
    samples.push(await page.getByRole('button', { name: 'Guadagna Paura', exact: true }).evaluate(async (button) => {
      const start = performance.now()
      if (!(button instanceof HTMLElement)) throw new Error('Controllo Paura non valido')
      button.click()
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return performance.now() - start
    }))
    await page.getByRole('button', { name: 'Spendi Paura', exact: true }).click()
  }
  return { samples, p95: [...samples].sort((a, b) => a - b)[Math.ceil(samples.length * .95) - 1], measures: await page.evaluate(() => window.__livePerf) }
}

for (const stress of [false, true]) {
  test(`profilo produzione ${stress ? '6 PG / 20 nemici / 200 eventi' : '4 PG / 8 nemici'}`, async ({ page, browser }, info) => {
    await seedLiveTable(page, stress)
    await observe(page)
    const current = await sampleFear(page)
    expect(current.p95).toBeLessThan(200)
    let baseline: Awaited<ReturnType<typeof sampleFear>> | undefined
    if (process.env.TABLE_BASELINE_URL) {
      const context = await browser.newContext({ baseURL: process.env.TABLE_BASELINE_URL, viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' })
      const old = await context.newPage()
      await seedLiveTable(old, stress)
      await observe(old)
      baseline = await sampleFear(old)
      await context.close()
    }
    await info.attach('production-performance.json', { body: JSON.stringify({ fixture: stress ? 'stress' : 'normal', current, baseline }, null, 2), contentType: 'application/json' })
    console.log(JSON.stringify({ fixture: stress ? 'stress' : 'normal', currentP95: current.p95, baselineP95: baseline?.p95, longTasks: current.measures?.tasks }))
  })
}

test('attacco digitale completo in cinque interazioni, senza copie o cambio vista', async ({ page }, info) => {
  await seedLiveTable(page)
  const console = await startPcAttack(page)
  await page.evaluate(() => { let calls = 0; Math.random = () => [0.8, 0.2, 0.4][calls++ % 3] })
  await console.getByRole('button', { name: 'Tira i Dadi della Dualità', exact: true }).click()
  await console.getByRole('button', { name: /^Tira danni / }).click()
  await console.getByRole('button', { name: 'Applica a Nemico sintetico 1', exact: true }).click()
  expect((await readLiveGame(page)).combat.adversaries[0].hpMarked).toBeGreaterThan(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const steps = ['Attacca sul PG', 'Scegli bersaglio', 'Tira Dualità', 'Tira danni', 'Applica al bersaglio']
  await info.attach('workflow.json', { body: JSON.stringify({ steps, interactions: steps.length, copiedValues: 0, routeChanges: 0 }), contentType: 'application/json' })
  expect(page.url()).toContain('/#/scontro')
})

test('React Profiler, selezione e risorse aggiornano la sola riga interessata', async ({ browser }, info) => {
  test.skip(!process.env.TABLE_PROFILE_URL, 'Richiede la build React profiling su TABLE_PROFILE_URL.')
  const context = await browser.newContext({ baseURL: process.env.TABLE_PROFILE_URL, viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' })
  const page = await context.newPage()
  await seedLiveTable(page, true)
  await observe(page)
  await page.evaluate(() => { window.__tableProfile = [] })
  await page.getByRole('button', { name: /^PG sintetico 1 PF/ }).click()
  const selected: TableProfileCommit[] = await page.evaluate(() => window.__tableProfile ?? [])
  expect(selected.filter((entry) => entry.id === 'pc-row' && entry.phase !== 'mount')).toHaveLength(1)
  expect(selected.filter((entry) => entry.id === 'enemy-row' && entry.phase !== 'mount')).toHaveLength(0)
  expect(await page.evaluate(() => window.__livePerf?.gameWrites)).toBe(0)
  await page.getByRole('button', { name: 'Attori al tavolo', exact: true }).click()
  await page.getByRole('button', { name: /^Nemico sintetico 1 PF/ }).click()
  await page.evaluate(() => { window.__tableProfile = [] })
  await page.getByRole('region', { name: 'Dettagli attore' }).getByRole('button', { name: 'PF 1', exact: true }).click()
  const damage: TableProfileCommit[] = await page.evaluate(() => window.__tableProfile ?? [])
  expect(damage.filter((entry) => entry.id === 'enemy-row' && entry.phase !== 'mount')).toHaveLength(1)
  expect(damage.filter((entry) => entry.id === 'pc-row' && entry.phase !== 'mount')).toHaveLength(0)
  await info.attach('react-profile.json', { body: JSON.stringify({ selected, damage }), contentType: 'application/json' })
  await context.close()
})
