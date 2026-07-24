import { test, expect } from '@playwright/test'

test.describe('Playground', () => {
  test('init, add, and commit a file, then see it in the commit graph', async ({
    page,
  }) => {
    await page.goto('/playground')
    const commandInput = page.getByLabel('git command input')

    await commandInput.fill('git init')
    await commandInput.press('Enter')
    await expect(page.locator('.terminal-history')).toContainText(
      'Initialized empty Git repository',
    )

    await page.getByRole('button', { name: '+ File' }).click()
    await page.getByLabel('New file name').fill('menu.txt')
    await page.getByLabel('New file name').press('Enter')
    await expect(page.getByRole('button', { name: 'menu.txt' })).toBeVisible()

    await commandInput.fill('git add menu.txt')
    await commandInput.press('Enter')
    await commandInput.fill('git commit -m "First save"')
    await commandInput.press('Enter')
    await expect(page.locator('.terminal-history')).toContainText(
      '[main] First save',
    )

    const commitGraph = page.getByRole('img', { name: 'Commit graph' })
    await expect(commitGraph.getByText('First save')).toBeVisible()
  })

  test('creates a file, edits its content, and stages it', async ({
    page,
  }) => {
    await page.goto('/playground')
    const commandInput = page.getByLabel('git command input')

    await commandInput.fill('git init')
    await commandInput.press('Enter')

    await page.getByRole('button', { name: '+ File' }).click()
    await page.getByLabel('New file name').fill('menu.txt')
    await page.getByLabel('New file name').press('Enter')

    await page.getByRole('button', { name: 'menu.txt' }).dblclick()
    await page
      .getByLabel('Editing menu.txt')
      .fill('Espresso\nFilter coffee\n')
    await page.getByRole('button', { name: 'Save' }).click()

    await commandInput.fill('git add menu.txt')
    await commandInput.press('Enter')
    await commandInput.fill('git status')
    await commandInput.press('Enter')

    await expect(page.locator('.terminal-history')).toContainText(
      'staged: menu.txt',
    )
  })

  test('reset clears history and returns to an uninitialized repo', async ({
    page,
  }) => {
    await page.goto('/playground')
    const commandInput = page.getByLabel('git command input')

    await commandInput.fill('git init')
    await commandInput.press('Enter')
    await expect(page.locator('.terminal-history')).toContainText(
      'Initialized empty Git repository',
    )

    await page.getByRole('button', { name: 'Reset' }).click()
    await expect(page.locator('.terminal-history')).not.toContainText(
      'Initialized empty Git repository',
    )

    await commandInput.fill('git status')
    await commandInput.press('Enter')
    await expect(page.locator('.terminal-history')).toContainText(
      'error: not a git repository — run git init first',
    )
  })
})
