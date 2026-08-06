import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { computeGraphLayout } from './computeGraphLayout'
import type { GraphLabel } from './computeGraphLayout'
import type { RepoState } from '../../git-engine'
import { MAX_SCALE, MIN_SCALE, clampPan, zoomIn, zoomOut } from './zoomPan'
import './CommitGraph.css'

interface CommitGraphProps {
  repoState: RepoState
  interactive?: boolean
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
  return NODE_RADIUS * 2 + PILL_PAD_X * 2 + LABEL_GAP + message.length * CHAR_WIDTH_ESTIMATE
}

function pillHeight(): number {
  return NODE_RADIUS * 2 + PILL_PAD_Y * 2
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

const DEFAULT_VIEW: ViewState = { scale: MIN_SCALE, tx: 0, ty: 0 }

function CommitGraph({ repoState, interactive = false }: CommitGraphProps) {
  const layout = computeGraphLayout(repoState)
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW)
  const [dragPointerId, setDragPointerId] = useState<number | null>(null)
  const dragOriginRef = useRef<{
    startX: number
    startY: number
    startTx: number
    startTy: number
  } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  if (layout.nodes.length === 0) {
    return <p className="commit-graph-empty">No commits yet.</p>
  }

  const width =
    LABEL_MARGIN + layout.laneCount * LANE_WIDTH + LABEL_WIDTH_BUDGET + MARGIN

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
  const topLabelCount = topNode
    ? (labelsByCommit.get(topNode.commitId)?.length ?? 0)
    : 0
  const topOffset =
    MARGIN + Math.max(0, topLabelCount - 1) * LABEL_LINE_HEIGHT

  const height = topOffset + MARGIN + (layout.rowCount - 1) * ROW_HEIGHT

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
    setView(DEFAULT_VIEW)
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('.commit-graph-controls')) {
      return
    }
    if (event.button !== 0) {
      return
    }
    dragOriginRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startTx: view.tx,
      startTy: view.ty,
    }
    setDragPointerId(event.pointerId)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // jsdom doesn't implement pointer capture — harmless in tests.
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const origin = dragOriginRef.current
    if (dragPointerId === null || event.pointerId !== dragPointerId || !origin) {
      return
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
    if (event.pointerId !== dragPointerId) return
    setDragPointerId(null)
    dragOriginRef.current = null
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
        return (
          <g key={node.commitId}>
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
            {labels.map((label, index) => (
              <text
                key={`${label.kind}-${label.text}`}
                x={x - NODE_RADIUS - LABEL_GAP}
                y={y + 4 - index * LABEL_LINE_HEIGHT}
                textAnchor="end"
                className={`commit-graph-label commit-graph-label-${label.kind}`}
                fill={laneColor(label.lane)}
              >
                {label.text}
              </text>
            ))}
          </g>
        )
      })}
    </>
  )

  const svg = (
    <svg
      ref={svgRef}
      className="commit-graph"
      role="img"
      aria-label="Commit graph"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMinYMax meet"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {interactive ? (
        <g
          className="commit-graph-transform"
          transform={`translate(${clampedView.tx},${clampedView.ty}) scale(${clampedView.scale})`}
        >
          {graphContent}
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
        dragPointerId !== null
          ? 'commit-graph-viewport commit-graph-viewport-dragging'
          : 'commit-graph-viewport'
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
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
