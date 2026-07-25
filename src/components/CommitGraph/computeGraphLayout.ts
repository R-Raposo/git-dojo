import type { CommitId, RepoState } from '../../git-engine'

export type GraphLabelKind = 'branch' | 'head' | 'remote-tracking' | 'tag'

export interface GraphNode {
  commitId: CommitId
  message: string
  parents: CommitId[]
  lane: number
  depth: number
  row: number
}

export interface GraphEdge {
  childId: CommitId
  parentId: CommitId
}

export interface GraphLabel {
  text: string
  commitId: CommitId
  kind: GraphLabelKind
  lane: number
}

export interface GraphLayout {
  nodes: GraphNode[]
  edges: GraphEdge[]
  labels: GraphLabel[]
  laneCount: number
  maxDepth: number
  rowCount: number
}

export function computeGraphLayout(repoState: RepoState): GraphLayout {
  const { commits, branches, head, remoteTrackingBranches, tags } = repoState

  // Ref tips in deterministic, priority order: local branches (alphabetical),
  // then a detached HEAD, then remote-tracking branches (alphabetical), then
  // tags (alphabetical).
  const tips: CommitId[] = []
  for (const name of Object.keys(branches).sort()) {
    tips.push(branches[name])
  }
  if (head.type === 'detached') {
    tips.push(head.commitId)
  }
  for (const name of Object.keys(remoteTrackingBranches).sort()) {
    tips.push(remoteTrackingBranches[name])
  }
  for (const name of Object.keys(tags ?? {}).sort()) {
    tips.push((tags ?? {})[name])
  }

  // Reachability: every ancestor of every tip.
  const reachable = new Set<CommitId>()
  const stack = [...tips]
  while (stack.length > 0) {
    const id = stack.pop()!
    if (reachable.has(id)) continue
    reachable.add(id)
    for (const parentId of commits[id].parents) {
      stack.push(parentId)
    }
  }

  // Depth = longest path from a root commit (root = 0).
  const depths = new Map<CommitId, number>()
  function depthOf(id: CommitId): number {
    const cached = depths.get(id)
    if (cached !== undefined) return cached
    const commit = commits[id]
    const depth =
      commit.parents.length === 0
        ? 0
        : 1 + Math.max(...commit.parents.map((parentId) => depthOf(parentId)))
    depths.set(id, depth)
    return depth
  }
  for (const id of reachable) depthOf(id)

  // Lane assignment: walk each tip's first-parent chain, claiming lanes as we
  // go and stopping as soon as we hit an already-claimed (shared) ancestor.
  const lanes = new Map<CommitId, number>()
  let nextLane = 0
  function claimLane(startId: CommitId) {
    if (lanes.has(startId)) return
    const lane = nextLane++
    let currentId: CommitId | undefined = startId
    while (currentId !== undefined && !lanes.has(currentId)) {
      lanes.set(currentId, lane)
      currentId = commits[currentId].parents[0]
    }
  }
  for (const tipId of tips) claimLane(tipId)

  const orderedByDepthDesc = (ids: Iterable<CommitId>) =>
    [...ids].sort((a, b) => depthOf(b) - depthOf(a) || a.localeCompare(b))

  // Sweep: commits reachable only via a merge commit's non-first parent (e.g.
  // a feature branch that was merged and then deleted) still need a lane.
  for (const id of orderedByDepthDesc(reachable).filter((id) => !lanes.has(id))) {
    claimLane(id)
  }

  // Row assignment: each node's vertical position. Nodes sharing a depth
  // (e.g. branches that have diverged but not yet merged) each get their
  // own consecutive row, ordered by lane, instead of sharing a row — two
  // nodes on the same row had their unbounded-width message/label text
  // collide horizontally regardless of lane spacing (issue #35).
  const rowOrder = [...reachable].sort(
    (a, b) => depthOf(b) - depthOf(a) || lanes.get(a)! - lanes.get(b)!,
  )
  const rows = new Map<CommitId, number>()
  rowOrder.forEach((id, index) => rows.set(id, index))

  const nodes: GraphNode[] = orderedByDepthDesc(reachable).map((id) => {
    const commit = commits[id]
    return {
      commitId: id,
      message: commit.message,
      parents: commit.parents,
      lane: lanes.get(id)!,
      depth: depthOf(id),
      row: rows.get(id)!,
    }
  })

  const edges: GraphEdge[] = nodes.flatMap((node) =>
    node.parents.map((parentId) => ({ childId: node.commitId, parentId })),
  )

  const labels: GraphLabel[] = []
  for (const name of Object.keys(branches).sort()) {
    const commitId = branches[name]
    labels.push({ text: name, commitId, kind: 'branch', lane: lanes.get(commitId)! })
  }
  if (head.type === 'branch') {
    const commitId = branches[head.branchName]
    if (commitId !== undefined) {
      labels.push({ text: 'HEAD', commitId, kind: 'head', lane: lanes.get(commitId)! })
    }
  } else {
    labels.push({
      text: 'HEAD',
      commitId: head.commitId,
      kind: 'head',
      lane: lanes.get(head.commitId)!,
    })
  }
  for (const name of Object.keys(remoteTrackingBranches).sort()) {
    const commitId = remoteTrackingBranches[name]
    labels.push({
      text: name,
      commitId,
      kind: 'remote-tracking',
      lane: lanes.get(commitId)!,
    })
  }

  for (const name of Object.keys(tags ?? {}).sort()) {
    const commitId = (tags ?? {})[name]
    labels.push({ text: name, commitId, kind: 'tag', lane: lanes.get(commitId)! })
  }

  return {
    nodes,
    edges,
    labels,
    laneCount: nextLane,
    maxDepth: nodes.reduce((max, node) => Math.max(max, node.depth), 0),
    rowCount: nodes.length,
  }
}
