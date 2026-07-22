import { Link } from 'react-router-dom'
import './HomePage.css'

interface GraphNode {
  x: number
  y: number
}

// Hand-authored positions (percent of the container box) for a decorative,
// non-semantic node/edge network — deliberately not a CommitGraph render;
// see docs/superpowers/specs/2026-07-22-site-ia-restructure-design.md §4.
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

function HomePage() {
  return (
    <section className="home-page">
      <svg
        className="home-bg-graph"
        data-testid="home-bg-graph"
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
      >
        {BG_EDGES.map(([fromIndex, toIndex], index) => {
          const from = BG_NODES[fromIndex]
          const to = BG_NODES[toIndex]
          return (
            <line
              key={index}
              className="home-bg-graph-edge"
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              style={{ animationDelay: `${index * 0.4}s` }}
            />
          )
        })}
        {BG_NODES.map((node, index) => (
          <circle
            key={index}
            className="home-bg-graph-node"
            cx={node.x}
            cy={node.y}
            r={1.4}
            style={{ animationDelay: `${index * 0.3}s` }}
          />
        ))}
      </svg>
      <div className="home-hero">
        <h1>Git Learning Game</h1>
        <p className="home-tagline">Learn git by actually using it.</p>
        <div className="home-cta-group">
          <Link to="/learn" className="home-cta-primary">
            Start Learning
          </Link>
          <Link to="/what-is-git" className="home-cta-secondary">
            What is git?
          </Link>
        </div>
      </div>
    </section>
  )
}

export default HomePage
