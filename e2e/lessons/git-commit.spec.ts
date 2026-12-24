import { test, expect } from '@playwright/test'

test('git-commit lesson: walkthrough then challenge happy path', async ({
  page,
}) => {
  await page.goto('/learn/git-commit')
  const commandInput = page.getByLabel('git command input')
  const commitGraph = page.getByRole('group', { name: 'Commit graph' })

  await expect(page.getByRole('heading', { name: 'Walkthrough' })).toBeVisible()

  await commandInput.fill('git status')
  await commandInput.press('Enter')
  await commandInput.fill('git commit -m "First save"')
  await commandInput.press('Enter')
  await expect(commitGraph.getByText('First save')).toBeVisible()

  await commandInput.fill('git log')
  await commandInput.press('Enter')

  await expect(
    page.getByRole('heading', { name: 'Walkthrough Complete!' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Start Challenge' }).click()
  await expect(
    page.getByRole('heading', { name: 'Your Challenge' }),
  ).toBeVisible()
  await expect(commitGraph.getByText('First save')).not.toBeVisible()

  await commandInput.fill('git add .')
  await commandInput.press('Enter')
  await commandInput.fill('git commit -m "Cafe is open"')
  await commandInput.press('Enter')

  await expect(commitGraph.getByText('Cafe is open')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Lesson Complete!' }),
  ).toBeVisible()

  await page.goto('/learn')
  const lessonItem = page
    .getByRole('listitem')
    .filter({ hasText: 'git commit' })
  await expect(lessonItem.getByText('completed')).toBeAttached()
})
