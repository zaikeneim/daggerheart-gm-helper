import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

/** Una vista da misurare; `open` porta la pagina in uno stato senza rotta propria e restituisce come chiuderlo. */
type View = { route: string; name?: string; open?: (page: Page) => Promise<() => Promise<unknown>> }

const views: View[] = [
  ...[
    '#/sessione',
    '#/scontro',
    '#/conti',
    '#/atmosfera',
    '#/campagna',
    '#/pg',
    '#/prepara',
    '#/narrativa',
    '#/compendio',
    '#/regole',
    '#/academy',
    '#/dati',
    '#/dati/icone',
  ].map((route) => ({ route })),
  {
    route: '#/sessione',
    name: 'plancia personalizzabile',
    open: async (page) => {
      const summary = page.locator('summary').filter({ hasText: 'Personalizza plancia' })
      await summary.click()
      await expect(page.getByRole('list', { name: 'Ordine dei pannelli' })).toBeVisible()
      return () => summary.click()
    },
  },
  {
    route: '#/sessione',
    name: 'ricerca globale',
    open: async (page) => {
      await page.keyboard.press('Control+k')
      const palette = page.getByRole('dialog', { name: 'Cerca nel tavolo' })
      await palette.getByRole('searchbox', { name: 'Termine di ricerca' }).fill('speranza')
      await expect(palette.getByRole('listitem').first()).toBeVisible()
      return () => page.keyboard.press('Escape')
    },
  },
]

type Audit = Record<string, unknown>
type Ring = { controllo: string; spessore: number; rapporto: number; ok: boolean } | null

test('audit UX: overflow, contrasto del testo e dei controlli, focus, nomi accessibili e tipografia su viste, plancia e ricerca', async ({ page }) => {
  test.setTimeout(330_000)
  const auditScript = await readFile(new URL('../scripts/ux-audit.js', import.meta.url), 'utf8')
  const measurements: { theme: string; width: number; route: string; result: Audit }[] = []
  const rings: { theme: string; route: string; ring: NonNullable<Ring> }[] = []
  const smallFear: { theme: string; width: number; name: string; size: string }[] = []

  // Un PG inventato con caselle vuote e segnate, così l'audit misura anche i tracciati.
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs'
    const [pc] = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key, JSON.stringify([{ ...pc, name: 'Ada inventata', hpMarked: 2, stressMarked: 1, armorMarked: 1, hope: 2 }]))
  })

  for (const theme of ['dark', 'light', 'witherwild', 'contrast']) {
    // Le rotte cambiano solo l'hash: un nuovo init script non cambia il tema della pagina già aperta.
    await page.evaluate((choice) => localStorage.setItem('cuore-della-tavola:tema', choice), theme)
    await page.reload()
    for (const width of [390, 768, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 })
      for (const view of views) {
        const route = view.name ? `${view.route} · ${view.name}` : view.route
        await page.goto(`/${view.route}`)
        await expect(page.locator('main')).not.toContainText('Caricamento…')
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
        const close = await view.open?.(page)
        await page.addScriptTag({ content: auditScript })
        const result = await page.evaluate(() => (window as unknown as { uxAudit: () => Audit }).uxAudit())
        measurements.push({ theme, width, route, result })
        if (route === '#/sessione') {
          // 2.5.8: le caselle della Paura nella barra sono piccole, quindi i controlli equivalenti restano da 24 px.
          const sizes = await page.locator('.fear-tracker button:not(.pip):visible').evaluateAll((buttons) =>
            buttons.map((b) => ({ name: b.getAttribute('aria-label') ?? '', w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height })))
          expect(sizes.length).toBeGreaterThanOrEqual(2)
          for (const { name, w, h } of sizes) if (w < 24 || h < 24) smallFear.push({ theme, width, name, size: `${w}×${h}` })
        }
        if (width === 1280) {
          // Anello del focus sui primi controlli raggiunti con il Tab, come al tavolo con la tastiera.
          // Negli stati aperti il Tab parte da dove sono stati aperti: la plancia o la finestra di ricerca, che trattiene il focus.
          if (!view.open) await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
          for (let i = 0; i < 20; i++) {
            await page.keyboard.press('Tab')
            const ring = await page.evaluate(() => (window as unknown as { uxFocusRing: () => Ring }).uxFocusRing())
            if (ring && !ring.ok) rings.push({ theme, route, ring })
          }
        }
        await close?.()
      }
    }
  }

  const failures = measurements.filter(({ result }) =>
    result.piuLargaDelloSchermo ||
    result.testoSotto12px !== 0 ||
    (result.contrastoBasso as unknown[])?.length > 0 ||
    (result.contrastoNonTestuale as unknown[])?.length > 0 ||
    (result.senzaNome as unknown[])?.length > 0,
  )
  expect(failures, JSON.stringify(failures, null, 2)).toEqual([])
  expect(rings, JSON.stringify(rings, null, 2)).toEqual([])
  expect(smallFear, JSON.stringify(smallFear, null, 2)).toEqual([])
})
