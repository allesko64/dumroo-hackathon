import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('503 (Service Unavailable)'))
      throw Error(message.text().slice(-600))
  })
})

test('edit, run, suppress, save, reload and delete a cohort', async ({ page }, info) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Open workspace' }).click()
  const run = page.getByRole('button', { name: 'Run query', exact: true }).first()
  await run.click()
  const results = page.locator('.results')
  await expect(results).toBeVisible()
  await expect(results.getByText('Matching patients')).toBeVisible()
  await expect(results.locator('.chart')).toHaveCount(3)
  await expect(results.locator('.chart').first()).toContainText('18–44')
  const explanation = results.getByLabel('Query explanation')
  const steps = explanation.getByRole('list', { name: 'Filter steps' })
  await expect(steps.getByRole('listitem')).toHaveCount(4)
  await expect(steps).toContainText('SNOMED 44054006')
  await expect(steps).toContainText('Age 18 or older')
  const sample = await page.getByText('Generated demo dataset', { exact: true }).isVisible()
  await expect(steps.getByRole('listitem').nth(2)).toContainText(sample ? 'excluded' : 'No change')
  await expect(steps).toContainText('HbA1c above 5.7%')
  await expect(steps).toContainText('later day than the first metformin prescription')
  const count = await results.locator('.result-summary b').first().innerText()
  await expect(steps.locator('.step-total').last()).toContainText(count + ' patients')
  await explanation.locator('summary').click()
  await expect(steps).toBeHidden()
  await explanation.locator('summary').click()
  await expect(steps).toBeVisible()
  await results.screenshot({ path: info.outputPath('results.png') })
  await page.getByLabel('Select condition', { exact: true }).selectOption('age')
  const age = page.getByLabel('Minimum age')
  await age.fill('120')
  await expect(results).not.toBeVisible()
  await run.click()
  await expect(page.getByText(/result withheld/i)).toBeVisible()
  await expect(explanation).toHaveCount(0)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByLabel('Query name').fill('Check age filter')
  await page.getByRole('dialog').getByText('Save', { exact: true }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.reload()
  const templates = page.getByLabel('Query templates')
  await templates.selectOption({ label: 'Check age filter' })
  await page.getByLabel('Select condition', { exact: true }).selectOption('age')
  await expect(age).toHaveValue('120')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Delete Check age filter' }).click()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Reset query' }).click()
  await page.getByRole('button', { name: 'Medication', exact: true }).click()
  await page.getByLabel('Select condition', { exact: true }).selectOption('lab')
  await expect(page.getByLabel('Timing')).toBeDisabled()
  await expect(page.getByLabel('Timing')).toHaveValue('any')
  await page.getByRole('button', { name: 'Any (OR)' }).click()
  await expect(page.locator('.query-row')).toContainText('OR')
  await templates.selectOption({ label: 'All patients' })
  await run.click()
  await expect(results.locator('.chart')).toHaveCount(2)
  await expect(results).toContainText('No filters applied')
})

test('explain cumulative matches and hide sensitive intermediate totals', async ({ page }, info) => {
  await page.goto('/workspace')
  const run = page.getByRole('button', { name: 'Run query', exact: true }).first()
  await page.getByLabel('Select condition', { exact: true }).selectOption('age')
  // The generated sample and the archive have different small-group boundaries.
  const age = (await page.getByText('Generated demo dataset', { exact: true }).isVisible()) ? '60' : '25'
  await page.getByLabel('Minimum age').fill(age)
  const response = page.waitForResponse('**/api/query')
  await run.click()
  const result = await (await response).json()
  expect(result.explanation.steps.map((step: { count: number | null }) => step.count)).toEqual([
    null,
    null,
    null,
    result.count,
  ])
  const explanation = page.getByLabel('Query explanation')
  await expect(explanation.getByText('Withheld', { exact: true })).toHaveCount(3)
  await expect(explanation).toContainText('Intermediate counts are hidden')
  await expect(explanation.locator('.step-track')).toHaveCount(0)
  await explanation.screenshot({ path: info.outputPath('masked.png') })
  await page.getByRole('button', { name: 'Any (OR)' }).click()
  await expect(explanation).toHaveCount(0)
  await run.click()
  await expect(explanation).toContainText('Each step adds only new matches')
  await expect(explanation).toContainText('This prescription alone qualifies')
  await expect(explanation).toContainText('Age ' + age + ' or older')
  await expect(explanation).toContainText('added')
  expect(await page.evaluate(() => document.body.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})
test('open the latest import report from the documentation', async ({ page }) => {
  await page.goto('/docs')
  await page.getByRole('link', { name: 'View data quality' }).click()
  await expect(page).toHaveURL(/\/quality$/)
  await expect(page.getByRole('heading', { name: 'Records by source' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Normalization' })).toBeVisible()
})

test('invalid input, loading, retry and editing after errors', async ({ page }) => {
  await page.goto('/workspace')
  const run = page.getByRole('button', { name: 'Run query', exact: true }).first()
  await page.getByLabel('Select condition', { exact: true }).selectOption('lab')
  const field = page.getByLabel('Lab threshold')
  await field.fill('')
  await expect(run).toBeDisabled()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('lab value')
  await field.fill('5.7')
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    '**/api/query',
    async (route) => {
      await gate
      await route.fulfill({ status: 503, json: { error: 'Offline' } })
    },
    { times: 1 },
  )
  await run.click()
  await expect(page.getByText('Counting matching patients…')).toBeVisible()
  release()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('database is unavailable')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.results')).toBeVisible()
  await page.getByLabel('Select condition', { exact: true }).selectOption('age')
  await page.getByLabel('Minimum age').fill('-1')
  await expect(page.getByRole('main').getByRole('alert')).toContainText('whole age')
  await expect(run).toBeDisabled()
  await expect(page.locator('.results')).toHaveCount(0)
})
test('open a template and adjust the cohort graph', async ({ page }, info) => {
  await page.goto('/')
  await page.getByRole('link', { name: /Hypertension & lisinopril/ }).click()
  await expect(page.getByLabel('Query templates')).toHaveValue('1')
  if (info.project.name === 'phone') {
    await page.locator('.compact-nodes .drug').click()
  } else {
    await page.locator('.canvas .drug').click()
    const node = page.locator('.canvas .diagnosis')
    const box = await node.boundingBox()
    await page.mouse.move(box!.x + 30, box!.y + 30)
    await page.mouse.down()
    await page.mouse.move(box!.x + 65, box!.y + 30, { steps: 8 })
    await page.mouse.up()
    await expect.poll(async () => (await node.boundingBox())!.x).toBeGreaterThan(box!.x + 10)
    await page.getByRole('button', { name: 'Auto layout' }).click()
    await page.locator('.canvas .drug').click()
  }
  await expect(page.getByLabel('Generic drug')).toHaveValue('lisinopril')
  await page.getByLabel('Generic drug').selectOption('metformin')
  await expect(page.locator('.query-row')).toContainText('metformin')
})
