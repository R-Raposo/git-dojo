import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const hero = (page: Page) => page.getByRole('heading', { name: 'GitDojo' })
const whatIsGit = (page: Page) =>
  page.getByRole('heading', { name: 'What is git?' })
const learning = (page: Page) =>
  page.getByRole('heading', { name: 'Learn by doing' })
const playground = (page: Page) =>
  page.getByRole('heading', { name: 'A safe place to experiment' })
const map = (page: Page) =>
  page.getByRole('navigation', { name: 'On this page' })

test('"What is git?" slides down to the section, and the map slides back up', async ({
  page,
}) => {
  await page.goto('/')
  await expect(whatIsGit(page)).not.toBeInViewport()

  await page.getByRole('link', { name: 'What is git?' }).first().click()
  await expect(whatIsGit(page)).toBeInViewport()
  await expect(page).toHaveURL('/#what-is-git')

  await map(page).getByRole('link', { name: 'Welcome' }).click()
  await expect(hero(page)).toBeInViewport()
  await expect(whatIsGit(page)).not.toBeInViewport()
})

test('the old /what-is-git address lands on the section', async ({ page }) => {
  await page.goto('/what-is-git')

  await expect(page).toHaveURL('/#what-is-git')
  await expect(whatIsGit(page)).toBeInViewport()
})

test('one wheel notch moves one section, and the map follows', async ({
  page,
}) => {
  await page.goto('/')
  await page.mouse.move(400, 400)
  const current = map(page).locator('[aria-current]')
  await expect(current).toHaveText('Welcome')

  await page.mouse.wheel(0, 100)
  await expect(current).toHaveText('What is git?')
  await expect(whatIsGit(page)).toBeInViewport()
  await page.waitForTimeout(800) // let the slide finish: a new gesture

  await page.mouse.wheel(0, 100)
  await expect(current).toHaveText('Learning')
  await expect(learning(page)).toBeInViewport()
  await page.waitForTimeout(800)

  await page.mouse.wheel(0, 100)
  await expect(current).toHaveText('Playground')
  await expect(playground(page)).toBeInViewport()
  await page.waitForTimeout(800)

  await page.mouse.wheel(0, -100)
  await expect(current).toHaveText('Learning')
})

test('a section taller than the screen can still be scrolled through', async ({
  page,
}) => {
  await page.goto('/#what-is-git')
  await page.addStyleTag({ content: '#what-is-git { min-height: 200vh }' })
  await page.mouse.move(400, 400)
  const scrollTop = () =>
    page
      .locator('#what-is-git')
      .evaluate((el) => el.getBoundingClientRect().top)
  await expect.poll(scrollTop).toBeCloseTo(0, 0)

  await page.mouse.wheel(0, 100)

  await expect.poll(scrollTop).toBeCloseTo(-100, 0)
})

test('small screens scroll freely', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.mouse.move(180, 400)

  await page.mouse.wheel(0, 100)

  const top = () =>
    page
      .locator('#what-is-git')
      .evaluate((el) => el.getBoundingClientRect().top)
  await expect.poll(top).toBeCloseTo(700, 0)
})
