import { computeGraphLayout } from './computeGraphLayout'
import type { GraphLabel } from './computeGraphLayout'
import type { RepoState } from '../../git-engine'
import './CommitGraph.css'

interface CommitGraphProps {
  repoState: RepoState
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

const NODE_RADIUS = 8
const LANE_WIDTH = 48
const ROW_HEIGHT = 56
const MARGIN = 32
const LABEL_GAP = 16
const LABEL_WIDTH_BUDGET = 220
// Ref labels (branch/HEAD/remote-tracking names) render to the LEFT of each
// node, right-aligned via textAnchor="end". Lane 0 sits at x = LABEL_MARGIN,
// so labels need their own reserved margin on the left — reusing the plain
// node MARGIN would clip labels off the left edge of the viewBox (x < 0).
const LABEL_MARGIN = 120

function nodeX(lane: number): number {
  return LABEL_MARGIN + lane * LANE_WIDTH
}

function nodeY(depth: number, maxDepth: number): number {
  return MARGIN + (maxDepth - depth) * ROW_HEIGHT
}

function CommitGraph({ repoState }: CommitGraphProps) {
  const layout = computeGraphLayout(repoState)

  if (layout.nodes.length === 0) {
    return <p className="commit-graph-empty">No commits yet.</p>
  }

  const width =
    LABEL_MARGIN + layout.laneCount * LANE_WIDTH + LABEL_WIDTH_BUDGET + MARGIN
  const height = MARGIN * 2 + (layout.maxDepth + 1) * ROW_HEIGHT

  const labelsByCommit = new Map<string, GraphLabel[]>()
  for (const label of layout.labels) {
    const existing = labelsByCommit.get(label.commitId)
    if (existing) {
      existing.push(label)
    } else {
      labelsByCommit.set(label.commitId, [label])
    }
  }

  const nodesById = new Map(layout.nodes.map((node) => [node.commitId, node]))

  return (
    <svg
      className="commit-graph"
      role="img"
      aria-label="Commit graph"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
    >
      {layout.edges.map((edge) => {
        const child = nodesById.get(edge.childId)!
        const parent = nodesById.get(edge.parentId)!
        return (
          <line
            key={`${edge.childId}-${edge.parentId}`}
            className="commit-graph-edge"
            x1={nodeX(child.lane)}
            y1={nodeY(child.depth, layout.maxDepth)}
            x2={nodeX(parent.lane)}
            y2={nodeY(parent.depth, layout.maxDepth)}
            stroke={laneColor(parent.lane)}
          />
        )
      })}
      {layout.nodes.map((node) => {
        const x = nodeX(node.lane)
        const y = nodeY(node.depth, layout.maxDepth)
        const labels = labelsByCommit.get(node.commitId) ?? []
        return (
          <g key={node.commitId}>
            <circle cx={x} cy={y} r={NODE_RADIUS} fill={laneColor(node.lane)} />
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
                y={y + 4 - index * 14}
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
    </svg>
  )
}

export default CommitGraph
