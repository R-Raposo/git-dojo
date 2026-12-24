import { test, expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

async function run(page: Page, command: string) {
  const input = page.getByLabel('git command input')
  await input.fill(command)
  await input.press('Enter')
}

async function commitFile(page: Page, file: string, message: string) {
  await page.getByRole('button', { name: '+ File' }).click()
  await page.getByLabel('New file name').fill(file)
  await page.getByLabel('New file name').press('Enter')
  await run(page, `git add ${file}`)
  await run(page, `git commit -m "${message}"`)
}

/** A point on the commit's message, which is always over its node. */
async function pointOn(page: Page, message: string) {
  const text = page
    .getByRole('group', { name: 'Commit graph' })
    .getByText(message, { exact: true })
  const box = (await text.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function clickCommit(page: Page, message: string) {
  const point = await pointOn(page, message)
  await page.mouse.click(point.x, point.y)
  return point
}

/** Waits out the opening animation, which scales the measured box. */
async function settledBox(locator: Locator) {
  await expect(locator).toHaveCSS('opacity', '1')
  return (await locator.boundingBox())!
}

test.describe('Commit details', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/playground')
    await run(page, 'git init')
    await commitFile(page, 'menu.txt', 'First save')
    await commitFile(page, 'recipes.txt', 'Second save')
  })

  test('opens beside the clicked commit, inside the viewport', async ({
    page,
  }) => {
    const point = await clickCommit(page, 'Second save')
    const card = page.getByRole('dialog', { name: 'Second save' })
    await expect(card).toBeVisible()
    await expect(card).toContainText('recipes.txt')

    const box = await settledBox(card)
    const viewport = page.viewportSize()!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)

    const gapX = Math.max(box.x - point.x, 0, point.x - (box.x + box.width))
    const gapY = Math.max(box.y - point.y, 0, point.y - (box.y + box.height))
    expect(gapX).toBeLessThanOrEqual(12)
    expect(gapY).toBeLessThanOrEqual(12)
  })

  test('dragging across a commit pans without opening it', async ({ page }) => {
    const transform = page.locator('.commit-graph-transform')
    const before = await transform.getAttribute('transform')
    const start = await pointOn(page, 'Second save')

    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(start.x - 20, start.y, { steps: 5 })
    await page.mouse.up()

    await expect(transform).not.toHaveAttribute('transform', before!)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('shows one commit at a time and closes on an outside click', async ({
    page,
  }) => {
    await clickCommit(page, 'Second save')
    const second = page.getByRole('dialog', { name: 'Second save' })
    await settledBox(second)
    await page.keyboard.press('Escape')
    await expect(second).toBeHidden()

    await clickCommit(page, 'First save')
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect(page.getByRole('dialog', { name: 'First save' })).toBeVisible()

    await page.getByLabel('git command input').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByLabel('git command input')).toBeFocused()
  })

  test('replaces the open commit, and toggles it closed', async ({ page }) => {
    // The upper commit's card opens upwards here, leaving the lower commit
    // uncovered.
    await clickCommit(page, 'Second save')
    const upperCard = page.getByRole('dialog', { name: 'Second save' })
    await settledBox(upperCard)

    const lowerNode = page
      .getByRole('button', { name: 'Show commit: First save' })
      .locator('circle')
    await lowerNode.click()
    await expect(upperCard).toBeHidden()
    const lowerCard = page.getByRole('dialog', { name: 'First save' })
    await settledBox(lowerCard)
    await expect(page.getByRole('dialog')).toHaveCount(1)

    await lowerNode.click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('opens from the keyboard and returns focus on Escape', async ({
    page,
  }) => {
    const node = page.getByRole('button', { name: 'Show commit: First save' })
    await node.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'First save' })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(node).toBeFocused()
  })

  test('copies a hash that the terminal accepts', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await clickCommit(page, 'First save')
    await page.getByRole('button', { name: 'Copy commit hash' }).click()
    await expect(page.getByRole('status')).toHaveText('Copied')

    const input = page.getByLabel('git command input')
    await input.click()
    await input.pressSequentially('git checkout ')
    await input.press('ControlOrMeta+V')
    await input.press('Enter')

    await expect(page.locator('.terminal-history')).toContainText(
      'HEAD is now at',
    )
  })
})
