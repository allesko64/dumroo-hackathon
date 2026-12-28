import { expect, test } from '@playwright/test'

test('page layouts and navigation', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(page.url() + ' ' + m.text().slice(-1800))
  })
  for (const path of ['', 'workspace', 'quality', 'docs']) {
    await page.goto('/' + path)
    await expect(page.locator('h1')).toBeVisible()
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    if (path === 'workspace')
      await expect(page.getByText('All conditions').filter({ visible: true })).toBeVisible()
    if (!path) await expect(page.locator('.art img')).toHaveJSProperty('complete', true)
    await page.screenshot({
      path: info.outputPath((path || 'home') + '.png'),
      fullPage: true,
      caret: 'initial',
    })
    expect
      .soft(await page.evaluate(() => document.body.scrollWidth - window.innerWidth), path)
      .toBeLessThanOrEqual(0)
  }
  await page.getByRole('link', { name: 'Helix home' }).first().click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Clinical data')
  if (info.project.name === 'phone')
    await page.getByRole('button', { name: 'Toggle navigation' }).click()
  await page.getByRole('link', { name: 'Data quality' }).click()
  await expect(page.getByRole('heading', { name: 'Data quality' })).toBeVisible()
  expect(errors).toEqual([])
})
