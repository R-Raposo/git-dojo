import { test, expect } from '@playwright/test'

// Real layout only: jsdom can't measure overflow, so the RTL tests can't
// catch the open list stretching these fixed-height pages. In-page code is
// passed as strings because this project's e2e tsconfig has no DOM types.
for (const path of ['/playground', '/learn/git-merge/challenge']) {
  test(`command reference scrolls inside its panel on ${path}`, async ({ page }) => {
    await page.goto(path)
    await page.getByRole('button', { name: 'Show commands' }).click()
    await page.evaluate(
      "document.querySelectorAll('details:not([open]) > summary').forEach((s) => s.click())",
    )
    await expect(page.locator('details[open]')).not.toHaveCount(0)
    await expect(page.locator('details:not([open])')).toHaveCount(0)

    const overflow = await page.evaluate<number>(
      'document.documentElement.scrollHeight - window.innerHeight',
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
}
