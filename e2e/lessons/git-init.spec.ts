import { test, expect } from '@playwright/test'

test('git-init lesson: walkthrough completes the lesson directly', async ({
  page,
}) => {
  await page.goto('/learn/git-init')

  await expect(page.getByRole('heading', { name: 'Walkthrough' })).toBeVisible()
  await expect(
    page.getByText('Turn this folder into a Git repository.'),
  ).toBeVisible()

  const commandInput = page.getByLabel('git command input')
  await commandInput.fill('git init')
  await commandInput.press('Enter')

  await expect(
    page.getByRole('heading', { name: 'Lesson Complete!' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Start Challenge' }),
  ).not.toBeVisible()

  await page.goto('/learn')
  const lessonItem = page.getByRole('listitem').filter({ hasText: 'git init' })
  await expect(lessonItem.getByText('completed')).toBeAttached()
})
