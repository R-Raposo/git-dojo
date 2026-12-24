# Home page sections: "What is git?", playground, map and snapping

## Goal

Make the site feel more dynamic: instead of a separate page, "What is git?"
is a section of the home page that the hero button slides down to. A third
section explains the playground. The page moves section by section, and a map
shows visitors that there is more below.

## Design

- The nav loses its "What is git?" entry (Learning and Playground remain).
- `WhatIsGitPage` becomes `src/components/WhatIsGitSection/`, always rendered
  below the home hero, so visitors who just scroll find it too.
- The URL hash drives movement. The hero button links to `#what-is-git` and
  the map's "Welcome" links to `/`; `HomePage` reacts to each location change by
  scrolling and moving focus to the matching heading. The browser's Back
  button and shareable links therefore work without extra state.
- Movement within the page is smooth. Arriving from elsewhere, or preferring
  reduced motion, jumps instead.
- The section's pieces fade and rise in, staggered, the first time it is seen
  (`src/hooks/useHasBeenInView.ts`, IntersectionObserver-based).
- The demo is stepped through by the visitor with "Back" and "Next"
  arrow buttons under it; it never plays by itself. The first frame shows only
  "Next", the last only "Back". Each frame has a caption explaining it.
- The first frame is "life before git": a folder of `menu_final_REALLY.txt`-style
  copies, shown with `FileExplorer` (`readOnly`, plus a new `showControls={false}`
  that hides its toolbar and breadcrumb). The other four are commit graphs.
- Both home sections use `.fluid-scale` (`src/index.css`): type, spacing and
  buttons grow with the viewport (limited by width and height) from the normal
  size on laptops and phones up to 2.5x. The demo graph is cropped to its
  labels through `CommitGraph`'s `horizontalWindow`, so they stay readable.
- The copy covers what git is, why it matters, and git vs GitHub.
- "What is git?" closes with a link to the lessons. The third section,
  `src/components/PlaygroundSection/`, pitches the playground as a safe place to
  experiment and links to it. Its terminal is a picture, not a real `Terminal`,
  because that focuses itself on mount; a test runs the pictured commands to
  prove they produce the pictured graph.
- Both share `src/components/HomeSection/` (full-height frame, heading, reveal).
- `src/components/SectionMap/` is pinned to the right edge: one linked dot per
  section, joined like a commit graph, the current one filled. Labels are
  hidden visually below 75rem wide, where there is no room beside the content.
- Scrolling settles on sections through CSS scroll snapping, on by media query
  (at least 64rem by 45rem). Smaller screens scroll freely, since sections are
  taller than the screen there. CSS alone springs back after a single wheel
  notch, so `src/hooks/useSectionWheel.ts` turns one wheel or trackpad gesture
  into one section, only while the CSS has snapping on.
- `/what-is-git` redirects to `/#what-is-git`.

## Testing

Component tests cover the scroll/focus rules, reveal and demo stepping.
`e2e/home.spec.ts` covers the real slide down, back up, and the redirect, wheel stepping and
the map.
