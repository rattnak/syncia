import { expect, test } from '@playwright/test'

const PROJECT = '/projects/proj-001'
const PAGES = ['/dashboard', '/briefing', '/supervisor', '/projects/new', PROJECT, `${PROJECT}?tab=updates`, `${PROJECT}?tab=team`, `${PROJECT}?task=task-001`, `${PROJECT}/settings`, '/invites/demo-invite-token-001', '/login']

for (const path of PAGES) {
  test(`${path} loads cleanly and fits the screen`, async ({ page }) => {
    const problems: string[] = []
    page.on('pageerror', (e) => problems.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) })
    await page.goto(path, { waitUntil: 'networkidle' })
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBe(0)
    expect(problems).toEqual([])
  })
}

test('a status change shows at once and goes back if saving fails', async ({ page }) => {
  await page.goto(PROJECT)
  const status = page.getByLabel('Status of Write homepage copy')
  await status.selectOption('done')
  await expect(page.getByText('2 of 3 done')).toBeVisible()

  await page.route('**/api/tasks/task-002', (route) => route.fulfill({ status: 403, json: { error: 'You cannot change this task.' } }))
  await status.selectOption('not_started')
  await expect(page.getByRole('alert').filter({ hasText: 'You cannot change this task.' })).toBeVisible()
  await expect(status).toHaveValue('done')
})

test('an edit in the task panel shows on the board', async ({ page }) => {
  await page.goto(PROJECT)
  await page.getByRole('button', { name: 'Write homepage copy' }).click()
  await expect(page).toHaveURL(/task=task-002/)
  const panel = page.getByRole('dialog', { name: 'Task', exact: true })
  await panel.getByLabel('Title').fill('Write the new homepage copy')
  await panel.getByRole('button', { name: 'Save changes' }).click()
  await expect(panel).toBeHidden()
  await expect(page.getByRole('button', { name: 'Write the new homepage copy' })).toBeVisible()
  await expect(page).not.toHaveURL(/task=/)
})

test('the task panel works by keyboard', async ({ page }) => {
  await page.goto(PROJECT)
  const row = page.getByRole('button', { name: 'Export legacy content' })
  await row.focus()
  await page.keyboard.press('Enter')
  const panel = page.getByRole('dialog', { name: 'Task', exact: true })
  await expect(panel).toBeVisible()

  // Esc closes the question first and leaves the panel open.
  await panel.getByRole('button', { name: 'Delete task' }).press('Enter')
  const question = page.getByRole('dialog', { name: /^Delete "Export/ })
  await expect(question).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(question).toBeHidden()
  await expect(panel).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(row).toBeFocused()
})

test('deleting a milestone keeps its tasks', async ({ page }) => {
  await page.goto(PROJECT)
  await page.getByRole('button', { name: 'Delete Content migration' }).click()
  await page.getByRole('button', { name: 'Delete milestone' }).click()
  await expect(page.getByLabel('Status of Content migration')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Export legacy content' })).toBeVisible()
  await expect(page.getByText('0 of 2 done')).toBeVisible()
})

test('tabs, invite links and Microsoft 365 links', async ({ page }) => {
  await page.goto(PROJECT)
  await page.getByRole('tab', { name: /Work/ }).press('ArrowLeft')
  await expect(page).toHaveURL(/tab=team/)
  await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible()

  await page.getByLabel('FHSU email address').fill('new_person@fhsu.edu')
  await page.getByRole('button', { name: 'Create link' }).click()
  await expect(page.getByRole('link', { name: 'Email' })).toHaveAttribute('href', /^mailto:new_person%40fhsu\.edu\?subject=Join%20TILT/)

  await expect(page.getByRole('link', { name: 'Open in Teams' })).toHaveAttribute('href', /^https:\/\/teams\.microsoft\.com\//)
  await expect(page.getByRole('link', { name: 'Schedule' })).toHaveAttribute('href', /meeting\/new\?subject=TILT.*attendees=j_smith%40fhsu\.edu%2Cb_johnson%40fhsu\.edu$/)
})

test('the AI answers from the demo only', async ({ page }) => {
  await page.goto(PROJECT)
  await page.getByRole('button', { name: 'Ask AI' }).click()
  await page.getByRole('button', { name: 'Summarize status' }).click()
  await expect(page.getByText(/^\[Demo\]/)).toBeVisible()
})

test('search opens a task', async ({ page }) => {
  await page.goto('/dashboard')
  await page.locator('input[type=search]:visible').fill('hero')
  await page.getByRole('link', { name: /Finalize hero section design/ }).click()
  await expect(page.getByRole('dialog', { name: 'Task', exact: true }).getByLabel('Title')).toHaveValue('Finalize hero section design')
})
