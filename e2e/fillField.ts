import { expect, type Locator } from '@playwright/test'

/** Native Firefox BiDi can set a field without delivering React's input event. */
export async function fillField(field: Locator, value: string): Promise<void> {
  if (field.page().context().browser()?.browserType().name() !== 'firefox') {
    await field.fill(value)
    return
  }
  await field.page().bringToFront()
  await field.click()
  await field.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A')
  await field.press('Backspace')
  await expect(field).toHaveValue('')
  if (value) await field.pressSequentially(value)
}
