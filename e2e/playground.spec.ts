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
})
