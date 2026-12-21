import { expect, test, type Locator } from '@playwright/test'
import { liveConsole, seedLiveTable } from './live-fixture.ts'

const unobscured = (locator: Locator) => locator.evaluate((element) => {
  const rect = element.getBoundingClientRect()
  const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
  return !!hit && (element === hit || element.contains(hit))
})

for (const viewport of [{ width: 1280, height: 800 }, { width: 1920, height: 1080 }, { width: 1024, height: 768 }, { width: 640, height: 400 }, { width: 390, height: 844 }]) {
  test(`console dopo scorrimento: titolo e conferma non coperti a ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await seedLiveTable(page)
    await page.evaluate(() => {
      const key = 'daggerheart-gm-helper:combat', combat = JSON.parse(localStorage.getItem(key)!)
      combat.environment = { id: 'focus-env', name: 'Ambiente sintetico', tier: 1, type: 'Event', description: 'Un ambiente inventato.', impulses: '', difficulty: 12, potentialAdversaries: '', source: 'custom', features: [{ kind: 'Action', name: 'Mossa sintetica', text: 'Una conseguenza confermata al tavolo.' }] }
      localStorage.setItem(key, JSON.stringify(combat))
    })
    await page.reload()
    await page.getByRole('button', { name: /^PG sintetico 1 PF/ }).click()
    await page.getByText('Ambiente e strumenti dello scontro', { exact: true }).click()
    await page.getByRole('region', { name: 'Ambiente Ambiente sintetico', exact: true }).getByRole('button', { name: 'Usa mossa', exact: true }).click()
    const console = liveConsole(page)
    const title = console.locator('h2')
    await expect(title).toBeFocused()
    await expect.poll(() => unobscured(title)).toBe(true)
    if (viewport.width === 640) {
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' })
      await title.scrollIntoViewIfNeeded()
      await expect.poll(() => unobscured(title)).toBe(true)
    }
    const layout = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, outside: [...document.querySelectorAll('body *')].filter((element) => { const rect = element.getBoundingClientRect(); return rect.width && rect.right > innerWidth + 1 }).slice(0, 20).map((element) => ({ tag: element.tagName, class: element.className, text: element.textContent?.slice(0, 70), width: element.getBoundingClientRect().width })) }))
    expect(layout.scrollWidth, JSON.stringify(layout)).toBeLessThanOrEqual(layout.width)
    const confirmation = console.getByRole('checkbox', { name: 'Confermo l’innesco, i destinatari e tutte le conseguenze selezionate.', exact: true })
    await confirmation.focus()
    await expect.poll(() => unobscured(confirmation)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(console).toBeHidden()
  })
}
