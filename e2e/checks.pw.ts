import { expect, test } from '@playwright/test'

test('invalid queries use the live API and leave the current cohort intact', async ({ page }, info) => {
  await page.goto('/workspace')
  const failures: string[] = []
  page.on('pageerror', (e) => failures.push(e.message))
  await page.getByRole('button', { name: 'Run query', exact: true }).first().click()
  const total = page.locator('.results .result-summary b').first()
  const original = await total.innerText()
  const responses: number[] = []
  page.on('response', (response) => {
    if (response.url().endsWith('/api/query')) responses.push(response.status())
  })
  await page.getByRole('button', { name: 'Try invalid queries' }).click()
  const dialog = page.getByRole('dialog', { name: 'Invalid query demo' })
  await dialog.getByRole('button', { name: 'Run all 4 checks' }).click()
  await expect(dialog.getByText('Rejected · 400')).toHaveCount(3)
  await expect(dialog.getByText('Withheld', { exact: true })).toBeVisible()
  await expect(dialog).toContainText('between 0 and 120')
  await expect(dialog).toContainText('Patient identifiers cannot')
  await expect(dialog).toContainText('Select a medication')
  expect(responses.sort()).toEqual([200, 400, 400, 400])
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: info.outputPath('checks.png') })
  await page.route('**/api/query', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }))
  await dialog.getByRole('button', { name: 'Run again' }).click()
  await expect(dialog.getByText('Unavailable', { exact: true })).toHaveCount(4)
  await expect(dialog.getByText('Rejected · 400')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(total).toHaveText(original)
  expect(failures).toEqual([])
})
