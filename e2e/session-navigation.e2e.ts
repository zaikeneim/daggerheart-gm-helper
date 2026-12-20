import { expect, test, type Page } from '@playwright/test'

async function expectUncovered(page: Page, selector: string) {
  await expect.poll(() => page.locator(selector).evaluate((target) => {
    const rect = target.getBoundingClientRect()
    const nav = document.querySelector('.session-section-nav')!.getBoundingClientRect()
    const header = document.querySelector('.topbar')!.getBoundingClientRect()
    return rect.top >= nav.bottom && rect.bottom <= window.innerHeight && nav.top >= header.bottom
  })).toBe(true)
}

test('la navigazione resta raggiungibile, sposta il focus e conserva rotta, note e risorse', async ({ page }) => {
  await page.goto('/#/pg')
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: /Nuovo PG/ }).first().click()
    await page.waitForURL(/pc-/)
  }
  await page.getByRole('navigation', { name: 'Sezioni dell’app' }).getByRole('link', { name: 'Sessione', exact: true }).click()
  const nav = page.getByRole('navigation', { name: 'Sezioni della sessione' })
  const group = nav.getByRole('button', { name: 'Il gruppo', exact: true })
  await group.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Il gruppo', exact: true })).toBeFocused()
  await expect(page.locator('#sessione-gruppo')).toHaveCSS('outline-style', 'solid')
  await expectUncovered(page, '#sessione-gruppo')
  await page.locator('.pc-quick-card').first().getByRole('button', { name: 'Stress più' }).click()

  await nav.getByRole('button', { name: 'Note e diario', exact: true }).click()
  const notes = page.getByRole('combobox', { name: 'Note di sessione' })
  await expect(notes).toBeFocused()
  await expectUncovered(page, '#sessione-note')
  await notes.pressSequentially('La promessa del faro.')
  await nav.getByRole('button', { name: 'Risorse e Paura', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Risorse e Paura', exact: true })).toBeFocused()
  await expectUncovered(page, '#sessione-risorse')

  await nav.getByRole('button', { name: 'Scena', exact: true }).focus()
  await page.keyboard.press('Space')
  await expect(page.getByRole('heading', { name: 'Scena in atto', exact: true })).toBeFocused()
  await expectUncovered(page, '#sessione-scena')
  await expect(page).toHaveURL(/#\/sessione$/)
  await page.reload()
  await expect(notes).toHaveValue('La promessa del faro.')
  await expect(page.locator('.resource-track-stress .track-label').first()).toContainText('Stress 1/')
  await page.goBack()
  await expect(page).toHaveURL(/#\/pg\/pc-/)
})

for (const theme of ['dark', 'light', 'witherwild', 'contrast']) {
  test(`accessi alla sessione nel tema ${theme}: finestra stretta e altezza ridotta`, async ({ page }, testInfo) => {
    await page.addInitScript((theme) => localStorage.setItem('cuore-della-tavola:tema', theme), theme)
    await page.setViewportSize({ width: 640, height: 450 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/#/sessione')
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    const nav = page.getByRole('navigation', { name: 'Sezioni della sessione' })
    for (const [name, id] of [['Note e diario', '#sessione-note'], ['Il gruppo', '#sessione-gruppo'], ['Scena', '#sessione-scena']]) {
      await nav.getByRole('button', { name, exact: true }).click()
      await expectUncovered(page, id)
    }
    await expect(nav.getByRole('button')).toHaveCount(4)
    await expect(page).toHaveURL(/#\/sessione$/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.setViewportSize({ width: 390, height: 800 })
    await nav.getByRole('button', { name: 'Note e diario', exact: true }).click()
    await expectUncovered(page, '#sessione-note')
    await page.screenshot({ path: testInfo.outputPath('session-navigation.png') })
  })
}

test('gli accessi alla sessione seguono la lingua inglese', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cuore-della-tavola:lingua', 'en'))
  await page.goto('/#/sessione')
  const nav = page.getByRole('navigation', { name: 'Session sections' })
  await nav.getByRole('button', { name: 'The party', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'The party', exact: true })).toBeFocused()
  await nav.getByRole('button', { name: 'Notes and journal', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Session notes' })).toBeFocused()
  await expect(page).toHaveURL(/#\/sessione$/)
})

test('il Tab inverso mantiene visibili i controlli dietro le barre della sessione', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 650 })
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await expect(page).toHaveURL(/#\/pg\/pc-/)
  await page.goto('/#/sessione')
  await page.getByRole('navigation', { name: 'Sezioni della sessione' }).getByRole('button', { name: 'Note e diario', exact: true }).click()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', { name: 'Archivia nello storico', exact: true })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('link', { name: 'Fai il primo backup', exact: true })).toBeFocused()
  await expectUncovered(page, '.session-workspace a[href="#/dati"]')
})

test('ridimensionare il testo al 200% aggiorna gli ingombri delle barre', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/#/sessione')
  await page.addStyleTag({ content: 'html { font-size: 200%; }' })
  const nav = page.getByRole('navigation', { name: 'Sezioni della sessione' })
  await nav.getByRole('button', { name: 'Il gruppo', exact: true }).click()
  await expectUncovered(page, '#sessione-gruppo')
  await nav.getByRole('button', { name: 'Scena', exact: true }).click()
  await expectUncovered(page, '#sessione-scena')
})
