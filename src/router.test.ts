import { describe, expect, it } from 'vitest'
import { router } from './router'

describe('router', () => {
  it('registers the dev commit-graph gallery route under the root layout', () => {
    const rootLayout = router.routes[0]
    const devRoute = rootLayout.children?.find(
      (route) => route.path === 'dev/commit-graph',
    )
    expect(devRoute).toBeDefined()
  })
})
