import './AppBackground.css'

interface GraphNode {
  x: number
  y: number
}

// Hand-authored positions (percent of one tile) for a decorative, non-semantic
// node/edge network — deliberately not a CommitGraph render; rendered site-wide
// behind every route by RootLayout. Two identical, full-viewport-height tiles
// are stacked and the pair is translated upward by exactly one tile height
// (100vh) on a loop: since both tiles are pixel-identical, the instant the
// animation wraps back to its start is visually indistinguishable from where
// it left off, so the flow never appears to reset.
const BG_NODES: GraphNode[] = [
  { x: 8, y: 15 },
  { x: 22, y: 40 },
  { x: 14, y: 68 },
  { x: 35, y: 20 },
  { x: 40, y: 55 },
  { x: 55, y: 12 },
  { x: 60, y: 45 },
  { x: 50, y: 78 },
  { x: 75, y: 30 },
  { x: 82, y: 60 },
  { x: 70, y: 85 },
  { x: 92, y: 18 },
]

const BG_EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [1, 3],
  [3, 4],
  [3, 5],
  [4, 6],
  [4, 7],
  [5, 6],
  [6, 8],
  [7, 10],
  [8, 9],
  [9, 10],
  [8, 11],
]

function renderTile(key: number) {
  return (
    <div className="app-bg-tile" key={key}>
      <svg
        className="app-bg-graph"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
      >
        {BG_EDGES.map(([fromIndex, toIndex], index) => {
          const from = BG_NODES[fromIndex]
          const to = BG_NODES[toIndex]
          return (
            <line
              key={index}
              className="app-bg-graph-edge"
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
            />
          )
        })}
        {BG_NODES.map((node, index) => (
          <circle
            key={index}
            className="app-bg-graph-node"
            cx={node.x}
            cy={node.y}
            r={1.4}
          />
        ))}
      </svg>
    </div>
  )
}

function AppBackground() {
  return (
    <div className="app-bg-graph-wrapper" data-testid="app-bg-graph" aria-hidden="true">
      <div className="app-bg-graph-flow">
        {renderTile(0)}
        {renderTile(1)}
      </div>
    </div>
  )
}

export default AppBackground
