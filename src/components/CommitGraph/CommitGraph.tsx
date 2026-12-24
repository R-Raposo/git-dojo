import { useEffect, useRef, useState } from 'react'
import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import { computeGraphLayout } from './computeGraphLayout'
import type { GraphLabel, GraphNode } from './computeGraphLayout'
import type { CommitId, RepoState } from '../../git-engine'
import {
  MAX_SCALE,
  MIN_SCALE,
  clampPan,
  fitScale,
  zoomIn,
  zoomOut,
} from './zoomPan'
import './CommitGraph.css'

interface CommitGraphProps {
  repoState: RepoState
  interactive?: boolean
  /**
   * For a non-interactive graph: show exactly this horizontal slice of the
   * drawing, with no pan margin, instead of a width derived from the content.
   * Sharing one slice across a sequence of related states keeps the commits
   * at the same size and position from one state to the next.
   */
  horizontalWindow?: { minX: number; width: number }
  /**
   * Makes each commit selectable by click, tap or keyboard. `anchor` is the
   * viewport point to show details beside. Needs `interactive`.
   */
  onCommitSelect?: (
    commitId: CommitId,
    anchor: { x: number; y: number },
  ) => void
}

const LANE_COLORS = [
  '#58a6ff',
  '#3fb950',
  '#d29922',
  '#f778ba',
  '#a371f7',
  '#79c0ff',
]

function laneColor(lane: number): string {
  return LANE_COLORS[lane % LANE_COLORS.length]
}

const NODE_RADIUS = 6
const LANE_WIDTH = 24
const ROW_HEIGHT = 44
const MARGIN = 28
// Extra padding around the whole graph, beyond MARGIN — see its usage
// (contentMinX/contentWidth/contentHeight -> minX/width/height) for why
// content-fitting margins alone aren't enough once zoom/pan enters the
// picture.
const PAN_MARGIN = 60
// How far, in screen pixels, the pointer must move before a press becomes a
// pan. Anything shorter stays an ordinary click on whatever is underneath.
const DRAG_THRESHOLD = 4
const LABEL_GAP = 12
const LABEL_WIDTH_BUDGET = 180
const LABEL_LINE_HEIGHT = 12
// Ref labels (branch/HEAD/remote-tracking names) render to the LEFT of each
// node, right-aligned via textAnchor="end". Lane 0 sits at x = LABEL_MARGIN,
// so labels need their own reserved margin on the left — reusing the plain
// node MARGIN would clip labels off the left edge of the viewBox (x < 0).
const LABEL_MARGIN = 100

const PILL_PAD_X = 8
const PILL_PAD_Y = 4
// Rendered text width can't be measured here (computeGraphLayout is a pure
// function with no DOM access, and CommitGraph doesn't measure rendered
// text elsewhere either) — .commit-graph-message is monospace, so estimate
// width from character count. This slightly over/under-estimates real
// glyph width depending on the browser's font metrics, but always errs
// toward fully covering the text rather than clipping it.
const CHAR_WIDTH_ESTIMATE = 6.5

function pillX(x: number): number {
  return x - NODE_RADIUS - PILL_PAD_X
}

function pillY(y: number): number {
  return y - NODE_RADIUS - PILL_PAD_Y
}

function pillWidth(message: string): number {
  return (
    NODE_RADIUS * 2 +
    PILL_PAD_X * 2 +
    LABEL_GAP +
    message.length * CHAR_WIDTH_ESTIMATE
  )
}

function pillHeight(): number {
  return NODE_RADIUS * 2 + PILL_PAD_Y * 2
}

const DARK_LANE_COLORS = [
  '#123a63',
  '#1c4d29',
  '#5c430e',
  '#6b2e4c',
  '#4a3170',
  '#1f4e73',
]

function darkLaneColor(lane: number): string {
  return DARK_LANE_COLORS[lane % DARK_LANE_COLORS.length]
}

const HEAD_PILL_COLOR = '#e3b341'

const LABEL_PILL_PAD_X = 6
const LABEL_PILL_HEIGHT = 16
// Label text is 0.65rem vs. the commit message's 0.7rem — a smaller
// per-glyph estimate than CHAR_WIDTH_ESTIMATE, same monospace-width
// reasoning as that constant's comment.
const LABEL_CHAR_WIDTH_ESTIMATE = 6

function labelPillWidth(text: string): number {
  return text.length * LABEL_CHAR_WIDTH_ESTIMATE + LABEL_PILL_PAD_X * 2
}

// LABEL_MARGIN is a fixed budget, sized for short branch/HEAD names — a
// long name's label (pill or plain text) can extend further left than
// LABEL_MARGIN reserves, pushing it past x = 0 and off the left edge of
// the viewBox entirely. Rather than growing LABEL_MARGIN itself (which
// would shift every node rightward even when nothing is close to
// overflowing), compute how far past 0 the single worst-case label reaches
// and widen the viewBox's visible window to the left by that amount.
// Reuses labelPillWidth as a safe upper-bound estimate for every label
// kind (plain-text labels render slightly narrower than a pill would, but
// close enough that a small extra margin is harmless).
function leftOverflow(labels: GraphLabel[]): number {
  let overflow = 0
  for (const label of labels) {
    const leftEdge =
      LABEL_MARGIN +
      label.lane * LANE_WIDTH -
      NODE_RADIUS -
      PILL_PAD_X -
      labelPillWidth(label.text) -
      MARGIN // small breathing room so the widest label doesn't sit flush against the viewBox edge
    if (leftEdge < -overflow) {
      overflow = -leftEdge
    }
  }
  return overflow
}

// The branch pill deliberately overlaps the node pill (rather than just
// touching it) — the node pill's existing translucent fill, painted on top
// of the branch pill's opaque fill in the overlap band, blends into a
// third, visibly distinct tone via ordinary SVG alpha compositing. Paint
// order matters: the branch pill must render before the node pill for this
// to work (see the per-node rendering below).
const BRANCH_PILL_OVERLAP = 24

function branchPillWidth(text: string): number {
  return labelPillWidth(text) + BRANCH_PILL_OVERLAP
}

function branchPillX(x: number, text: string): number {
  // Left edge unchanged from the non-overlap version — only the width (and
  // therefore the right edge) grows, via branchPillWidth above.
  return pillX(x) - labelPillWidth(text)
}

const HEAD_PILL_BACKGROUND = '#000000'

function headPillX(x: number, text: string): number {
  // Right edge matches the node pill's left edge (the original,
  // non-overlap-extended seam) — deliberately NOT the branch pill's wider
  // overlap-extended edge, so HEAD sits close to the branch name text
  // (which ends at roughly this same x) rather than out over the blend
  // band.
  return pillX(x) - labelPillWidth(text)
}

// The HEAD pill's right edge (headPillX above) doesn't match the generic
// label x formula (x - NODE_RADIUS - LABEL_GAP) used by every other label
// — reusing that here would let the text overflow the pill's left edge.
// Anchor the text to the pill's own right edge instead, with the same
// internal padding used elsewhere.
function headPillTextX(x: number): number {
  return pillX(x) - LABEL_PILL_PAD_X
}

function headPillY(labelBaselineY: number): number {
  // Tuned so that when HEAD immediately follows one branch (index 1, the
  // common case), the resulting rect's bottom edge sits 4px above the
  // branch/node pill row's top edge (pillY(y)): at index 1,
  // labelBaselineY = y - 8, so this returns y - 30; bottom edge is then
  // y - 30 + LABEL_PILL_HEIGHT (16) = y - 14, vs. pillY(y) = y - 10 — a 4px
  // gap. At index 0 there's no collision risk regardless (HEAD sits to the
  // left of the node/commit pill's x-range at that row, not stacked above
  // it); at index >= 2 there's strictly more clearance than index 1.
  return labelBaselineY - 22
}

// The HEAD pill's 16px-tall rect, offset -22 from its own label baseline
// (headPillY above), occupies more vertical room than the plain 12px
// (LABEL_LINE_HEIGHT) band every other stacked label assumes it has. When
// another label (remote-tracking, tag) stacks directly above HEAD in the
// label order, that label's ordinary per-index baseline lands inside the
// HEAD pill's own rect — found by dogfooding a synced main/HEAD/origin
// commit, a common state (e.g. right after a clean push or pull). Any
// label whose index sits above HEAD's needs its baseline pushed up by
// this much further to clear the pill's top edge with a small visible
// gap: pill top is 22px above HEAD's baseline vs. the normal 12px a
// one-index step provides, plus 4px of breathing room = 14.
const HEAD_PILL_EXTRA_ABOVE = 14

// Returns HEAD_PILL_EXTRA_ABOVE if this commit's label stack has HEAD
// somewhere other than its topmost (last) position — i.e. at least one
// other label is stacked above it and needs the extra clearance — or 0
// otherwise (no HEAD label here, or HEAD is already the topmost label
// with nothing above it to collide with).
function headExtraSpace(labels: GraphLabel[]): number {
  const headIndex = labels.findIndex((label) => label.kind === 'head')
  return headIndex !== -1 && headIndex < labels.length - 1
    ? HEAD_PILL_EXTRA_ABOVE
    : 0
}

// The HEAD pill moves independently of the generic label-stack baseline
// (headPillY above), so its text must be repositioned to match — reusing
// the plain labelBaselineY here would leave the text outside the now-offset
// pill. Vertically centers the text within the pill's own height.
function headPillTextY(labelBaselineY: number): number {
  return headPillY(labelBaselineY) + LABEL_PILL_HEIGHT - 5
}

function nodeX(lane: number): number {
  return LABEL_MARGIN + lane * LANE_WIDTH
}

function nodeY(row: number, topOffset: number): number {
  return topOffset + row * ROW_HEIGHT
}

interface ViewState {
  scale: number
  tx: number
  ty: number
}

// Only used for the very first paint, before the auto-fit useEffect below
// runs and replaces it with the real fitScale(...) result — see the
// auto-fit-zoom design doc.
const DEFAULT_VIEW: ViewState = { scale: MIN_SCALE, tx: 0, ty: 0 }

function circleCenter(node: SVGGElement): { x: number; y: number } {
  const box = node.querySelector('circle')!.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

function CommitGraph({
  repoState,
  interactive = false,
  horizontalWindow,
  onCommitSelect,
}: CommitGraphProps) {
  const layout = computeGraphLayout(repoState)

  // Widens the viewBox leftward (via a negative min-x) instead of clipping
  // a long branch/HEAD name's label — see leftOverflow's comment.
  const contentMinX = -leftOverflow(layout.labels)
  const contentWidth =
    LABEL_MARGIN +
    layout.laneCount * LANE_WIDTH +
    LABEL_WIDTH_BUDGET +
    MARGIN -
    contentMinX

  const labelsByCommit = new Map<string, GraphLabel[]>()
  for (const label of layout.labels) {
    const existing = labelsByCommit.get(label.commitId)
    if (existing) {
      existing.push(label)
    } else {
      labelsByCommit.set(label.commitId, [label])
    }
  }

  // The topmost commit's stacked ref labels (HEAD/branch/remote-tracking, one
  // above the last) climb above its node — pad the top enough that the
  // highest stacked label doesn't touch the viewBox edge.
  const topNode = layout.nodes.find((node) => node.row === 0)
  const topLabels = topNode ? (labelsByCommit.get(topNode.commitId) ?? []) : []
  const topLabelCount = topLabels.length
  const topOffset =
    MARGIN +
    Math.max(0, topLabelCount - 1) * LABEL_LINE_HEIGHT +
    headExtraSpace(topLabels)

  const contentHeight = topOffset + MARGIN + (layout.rowCount - 1) * ROW_HEIGHT

  // Extra breathing room on every side, beyond what's strictly needed to
  // avoid clipping at rest — without this, zooming in on content sitting
  // right at the content bounds (e.g. a long branch name near the left
  // edge) leaves no room to pan further in that direction, permanently
  // cutting part of it off however far you zoom or pan.
  const minX = contentMinX - PAN_MARGIN
  const width = contentWidth + PAN_MARGIN * 2
  const minY = -PAN_MARGIN
  const height = contentHeight + PAN_MARGIN * 2

  const viewBox =
    horizontalWindow && !interactive
      ? { ...horizontalWindow, minY: 0, height: contentHeight }
      : { minX, minY, width, height }

  // Derived from the fit's actual geometric inputs (already computed above)
  // rather than raw node/lane/row counts — this strictly dominates a
  // counts-based key, since it also changes on a ref-only relabeling (e.g.
  // `git branch`/`git checkout` adding or removing a label at an
  // already-laned commit, with no new node/lane/row) that moves
  // contentWidth/contentHeight (via topOffset/leftOverflow) without moving
  // any count. Stays stable across unrelated repoState mutations (editing a
  // working-directory file, staging changes) that don't touch
  // computeGraphLayout's output shape at all. See the auto-fit-zoom design
  // doc.
  const graphShapeKey = `${contentWidth}-${contentHeight}`

  const [view, setView] = useState<ViewState>(DEFAULT_VIEW)
  const [isPanning, setIsPanning] = useState(false)
  const dragOriginRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    startTx: number
    startTy: number
    panning: boolean
  } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (layout.nodes.length === 0) {
      return
    }
    setView({
      scale: fitScale(
        contentWidth,
        contentHeight,
        contentWidth + PAN_MARGIN,
        contentHeight + PAN_MARGIN,
      ),
      tx: 0,
      ty: 0,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberately
    // scoped to graph shape, not every repoState/geometry field — see
    // docs/superpowers/specs/2026-08-06-commit-graph-auto-fit-zoom-design.md
  }, [graphShapeKey])

  if (layout.nodes.length === 0) {
    return <p className="commit-graph-empty">No commits yet.</p>
  }

  const clampedView = {
    scale: view.scale,
    ...clampPan(view.tx, view.ty, view.scale, width, height),
  }

  const nodesById = new Map(layout.nodes.map((node) => [node.commitId, node]))

  function handleZoomIn() {
    setView((prev) => {
      const scale = zoomIn(prev.scale)
      const { tx, ty } = clampPan(prev.tx, prev.ty, scale, width, height)
      return { scale, tx, ty }
    })
  }

  function handleZoomOut() {
    setView((prev) => {
      const scale = zoomOut(prev.scale)
      const { tx, ty } = clampPan(prev.tx, prev.ty, scale, width, height)
      return { scale, tx, ty }
    })
  }

  function handleReset() {
    setView({
      scale: fitScale(
        contentWidth,
        contentHeight,
        contentWidth + PAN_MARGIN,
        contentHeight + PAN_MARGIN,
      ),
      tx: 0,
      ty: 0,
    })
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('.commit-graph-controls')) {
      return
    }
    if (event.button !== 0) {
      return
    }
    dragOriginRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTx: view.tx,
      startTy: view.ty,
      panning: false,
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const origin = dragOriginRef.current
    if (!origin || event.pointerId !== origin.pointerId) {
      return
    }
    if (!origin.panning) {
      const distance = Math.hypot(
        event.clientX - origin.startX,
        event.clientY - origin.startY,
      )
      if (distance <= DRAG_THRESHOLD) {
        return
      }
      origin.panning = true
      setIsPanning(true)
      // Capture only now, not on press: once captured, the browser sends the
      // eventual click to this viewport instead of the commit underneath.
      // That is right for a drag and wrong for a plain click.
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // jsdom doesn't implement pointer capture — harmless in tests.
      }
    }
    const ctm = svgRef.current?.getScreenCTM?.()
    const ratio = ctm ? 1 / ctm.a : 1
    const dx = (event.clientX - origin.startX) * ratio
    const dy = (event.clientY - origin.startY) * ratio
    setView((prev) => {
      const { tx, ty } = clampPan(
        origin.startTx + dx,
        origin.startTy + dy,
        prev.scale,
        width,
        height,
      )
      return { ...prev, tx, ty }
    })
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerId !== dragOriginRef.current?.pointerId) return
    dragOriginRef.current = null
    setIsPanning(false)
  }

  // Before capture, a release outside the viewport is never seen here, so a
  // forgotten press would start panning on the next hover.
  function handlePointerLeave(event: ReactPointerEvent<HTMLDivElement>) {
    const origin = dragOriginRef.current
    if (origin && !origin.panning && event.pointerId === origin.pointerId) {
      dragOriginRef.current = null
    }
  }

  const selectable = interactive && onCommitSelect !== undefined

  function selectionProps(node: GraphNode) {
    if (!interactive || !onCommitSelect) return {}
    return {
      className: 'commit-graph-node-button',
      role: 'button',
      tabIndex: 0,
      'aria-label': `Show commit: ${node.message}`,
      onClick: (event: ReactMouseEvent<SVGGElement>) => {
        // Assistive technology can trigger a click with no pointer position.
        const anchor =
          event.detail === 0
            ? circleCenter(event.currentTarget)
            : { x: event.clientX, y: event.clientY }
        onCommitSelect(node.commitId, anchor)
      },
      onKeyDown: (event: ReactKeyboardEvent<SVGGElement>) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        onCommitSelect(node.commitId, circleCenter(event.currentTarget))
      },
    }
  }

  const graphContent = (
    <>
      {layout.edges.map((edge) => {
        const child = nodesById.get(edge.childId)!
        const parent = nodesById.get(edge.parentId)!
        return (
          <line
            key={`${edge.childId}-${edge.parentId}`}
            className="commit-graph-edge"
            x1={nodeX(child.lane)}
            y1={nodeY(child.row, topOffset)}
            x2={nodeX(parent.lane)}
            y2={nodeY(parent.row, topOffset)}
            stroke={laneColor(parent.lane)}
          />
        )
      })}
      {layout.nodes.map((node) => {
        const x = nodeX(node.lane)
        const y = nodeY(node.row, topOffset)
        const labels = labelsByCommit.get(node.commitId) ?? []
        const bottomLabel = labels[0]
        const hasBranchPill = bottomLabel?.kind === 'branch'
        const headIndex = labels.findIndex((label) => label.kind === 'head')
        return (
          <g key={node.commitId} {...selectionProps(node)}>
            {hasBranchPill && (
              <rect
                className="commit-graph-branch-pill"
                x={branchPillX(x, bottomLabel.text)}
                y={pillY(y)}
                width={branchPillWidth(bottomLabel.text)}
                height={pillHeight()}
                rx={pillHeight() / 2}
                fill={darkLaneColor(bottomLabel.lane)}
              />
            )}
            <rect
              className="commit-graph-node-pill"
              x={pillX(x)}
              y={pillY(y)}
              width={pillWidth(node.message)}
              height={pillHeight()}
              rx={pillHeight() / 2}
              fill={laneColor(node.lane)}
              fillOpacity={0.35}
            />
            <circle
              cx={x}
              cy={y}
              r={NODE_RADIUS}
              fill={laneColor(node.lane)}
              className={
                node.parents.length > 1
                  ? 'commit-graph-node commit-graph-node-merge'
                  : 'commit-graph-node'
              }
            />
            <text
              x={x + NODE_RADIUS + LABEL_GAP}
              y={y + 4}
              className="commit-graph-message"
            >
              {node.message}
            </text>
            {labels.map((label, index) => {
              // A label stacked above HEAD (index > headIndex) needs extra
              // clearance from HEAD's oversized pill — see headExtraSpace.
              const extra =
                headIndex !== -1 && index > headIndex
                  ? HEAD_PILL_EXTRA_ABOVE
                  : 0
              const labelBaselineY = y + 4 - index * LABEL_LINE_HEIGHT - extra

              if (label.kind === 'branch' && index === 0) {
                // The pill itself is rendered before the node pill (above,
                // outside this loop) so it paints behind it for the
                // overlap blend — only the text belongs here.
                return (
                  <text
                    key={`${label.kind}-${label.text}`}
                    x={x - NODE_RADIUS - LABEL_GAP}
                    y={labelBaselineY}
                    textAnchor="end"
                    className="commit-graph-label commit-graph-label-branch"
                  >
                    {label.text}
                  </text>
                )
              }

              if (label.kind === 'head') {
                // Rendered separately, after every node (see below the
                // nodes.map call) — HEAD needs to paint on top of the
                // entire graph (other nodes' pills, edges, everything),
                // not just its own node's other elements, which this
                // per-node loop can't guarantee.
                return null
              }

              return (
                <text
                  key={`${label.kind}-${label.text}`}
                  x={x - NODE_RADIUS - LABEL_GAP}
                  y={labelBaselineY}
                  textAnchor="end"
                  className={`commit-graph-label commit-graph-label-${label.kind}`}
                  fill={laneColor(label.lane)}
                >
                  {label.text}
                </text>
              )
            })}
          </g>
        )
      })}
      {layout.nodes.flatMap((node) => {
        const labels = labelsByCommit.get(node.commitId) ?? []
        return labels
          .map((label, index) => ({ label, index }))
          .filter(({ label }) => label.kind === 'head')
          .map(({ label, index }) => {
            const x = nodeX(node.lane)
            const y = nodeY(node.row, topOffset)
            const labelBaselineY = y + 4 - index * LABEL_LINE_HEIGHT
            const width = labelPillWidth(label.text)
            // The HEAD pill is painted above every node, so it must not
            // swallow clicks meant for a commit underneath it.
            return (
              <g
                key={`head-${node.commitId}`}
                pointerEvents={selectable ? 'none' : undefined}
              >
                <rect
                  className="commit-graph-head-pill"
                  x={headPillX(x, label.text)}
                  y={headPillY(labelBaselineY)}
                  width={width}
                  height={LABEL_PILL_HEIGHT}
                  rx={LABEL_PILL_HEIGHT / 2}
                  fill={HEAD_PILL_BACKGROUND}
                  stroke={HEAD_PILL_COLOR}
                  strokeWidth={1.2}
                />
                <text
                  x={headPillTextX(x)}
                  y={headPillTextY(labelBaselineY)}
                  textAnchor="end"
                  className="commit-graph-label commit-graph-label-head"
                  fill={HEAD_PILL_COLOR}
                >
                  {label.text}
                </text>
              </g>
            )
          })
      })}
    </>
  )

  const svg = (
    <svg
      ref={svgRef}
      className="commit-graph"
      role={selectable ? 'group' : 'img'}
      aria-label="Commit graph"
      viewBox={`${viewBox.minX} ${viewBox.minY} ${viewBox.width} ${viewBox.height}`}
      preserveAspectRatio="xMinYMax meet"
      style={{ aspectRatio: `${viewBox.width} / ${viewBox.height}` }}
    >
      {interactive ? (
        // `scale(...)` below scales around this <g>'s own coordinate origin
        // (0,0), not around the viewBox's own corner (minX, minY) — which
        // only coincide when minX/minY are both 0. They aren't: minY is
        // always -PAN_MARGIN, and minX goes further negative than that
        // whenever leftOverflow() widens the viewBox for a long branch/HEAD
        // name. Left uncorrected, zooming in pushes that far-negative-x
        // content proportionally further left (e.g. -308 at scale 1.6
        // becomes -493), off the still-fixed viewBox window, and
        // clampPan's tx <= 0 bound never lets panning compensate for it —
        // found by dogfooding a long branch name. This static outer <g>
        // re-anchors the scale to (minX, minY) instead: at rest (tx=ty=0,
        // the inner group's own semantics, untouched), the point (minX,
        // minY) always maps back to (minX, minY) regardless of scale, so
        // the viewBox's own top-left is never pushed out of view.
        <g
          transform={`translate(${minX * (1 - clampedView.scale)},${minY * (1 - clampedView.scale)})`}
        >
          <g
            className="commit-graph-transform"
            transform={`translate(${clampedView.tx},${clampedView.ty}) scale(${clampedView.scale})`}
          >
            {graphContent}
          </g>
        </g>
      ) : (
        graphContent
      )}
    </svg>
  )

  if (!interactive) {
    return svg
  }

  return (
    <div
      className={
        isPanning
          ? 'commit-graph-viewport commit-graph-viewport-dragging'
          : 'commit-graph-viewport'
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerLeave}
    >
      {svg}
      <div className="commit-graph-controls">
        <button
          type="button"
          className="btn btn-secondary commit-graph-control-button"
          aria-label="Zoom in"
          onClick={handleZoomIn}
          disabled={view.scale >= MAX_SCALE}
        >
          +
        </button>
        <button
          type="button"
          className="btn btn-secondary commit-graph-control-button"
          aria-label="Zoom out"
          onClick={handleZoomOut}
          disabled={view.scale <= MIN_SCALE}
        >
          −
        </button>
        <button
          type="button"
          className="btn btn-secondary commit-graph-control-button"
          aria-label="Reset view"
          onClick={handleReset}
        >
          Reset
        </button>
      </div>
    </div>
  )
}

export default CommitGraph
