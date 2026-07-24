import { test, expect } from '@playwright/test'

test('git-add lesson: walkthrough then challenge happy path', async ({
  page,
}) => {
  await page.goto('/learn/git-add')
  const commandInput = page.getByLabel('git command input')

  await expect(page.getByRole('heading', { name: 'Walkthrough' })).toBeVisible()

  const walkthroughCommands = [
    'git status',
    'git add menu.txt',
    'git status',
    'git add .',
    'git restore --staged recipes.txt',
    'git status',
  ]
  for (const command of walkthroughCommands) {
    await commandInput.fill(command)
    await commandInput.press('Enter')
  }

  await expect(
    page.getByRole('heading', { name: 'Walkthrough Complete!' }),
  ).toBeVisible()
  await expect(page.locator('.terminal-history')).toContainText(
    'untracked: recipes.txt',
  )

  await page.getByRole('button', { name: 'Start Challenge' }).click()

  await expect(
    page.getByRole('heading', { name: 'Your Challenge' }),
  ).toBeVisible()
  await expect(page.locator('.terminal-history')).not.toContainText(
    'untracked: recipes.txt',
  )

  await commandInput.fill('git add menu.txt')
  await commandInput.press('Enter')
  await commandInput.fill('git add specials.txt')
  await commandInput.press('Enter')

  await expect(
    page.getByRole('heading', { name: 'Lesson Complete!' }),
  ).toBeVisible()

  await page.goto('/learn')
  const lessonItem = page.getByRole('listitem').filter({ hasText: 'git add' })
  await expect(lessonItem.getByText('completed')).toBeAttached()
})
