import { expect, test } from '@playwright/test'

/**
 * La barra in alto resta su una riga a ogni larghezza desktop: le 12 caselle della Paura su una sola fila e
 * «Tira dadi» su una riga. Fra 1100 e 1365 px nome dell'app, etichetta «Cerca» e caselle non ci stavano insieme.
 */
test('barra in alto: una riga e caselle della Paura su una fila da 1100 a 1920 px', async ({ page }) => {
  await page.goto('/#/sessione')
  await expect(page.getByRole('button', { name: 'Tira dadi' })).toBeVisible()
  const wrapped: string[] = []
  for (let width = 1100; width <= 1920; width += 20) {
    await page.setViewportSize({ width, height: 800 })
    const bar = await page.evaluate(() => {
      const pips = [...document.querySelectorAll<HTMLElement>('.fear-tracker .pip')].filter((pip) => pip.getBoundingClientRect().width > 0)
      const dice = document.querySelector<HTMLElement>('.dice-button')!
      return {
        pipRows: new Set(pips.map((pip) => Math.round(pip.getBoundingClientRect().top))).size,
        pips: pips.length,
        diceHeight: Math.round(dice.getBoundingClientRect().height),
      }
    })
    if (bar.pips !== 12 || bar.pipRows !== 1 || bar.diceHeight > 48) wrapped.push(`${width}px ${JSON.stringify(bar)}`)
  }
  expect(wrapped).toEqual([])
  // senza etichetta visibile il pulsante conserva il nome accessibile
  await page.setViewportSize({ width: 1150, height: 800 })
  await expect(page.getByRole('button', { name: 'Tira dadi' })).toBeVisible()
})
