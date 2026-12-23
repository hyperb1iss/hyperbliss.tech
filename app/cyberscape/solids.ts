// app/cyberscape/solids.ts
//
// Every solid in CyberScape is one point on a single path:
//
//   tetrahedron · octahedron · icosahedron · cuboctahedron · cube · dodecahedron
//        0             1             2               3            4         5
//
// Walk between two whole numbers and one solid turns into the next with no
// cross-fade, because each stretch is a real geometric motion: cutting corners
// off a tetrahedron leaves an octahedron, Buckminster Fuller's jitterbug twists
// that through the icosahedron into a cuboctahedron, a cube with its corners
// cut is the same cuboctahedron, and raising a roof on each face of a cube
// makes the dodecahedron.

const INV_PHI = (Math.sqrt(5) - 1) / 2

export const SOLID_COUNT = 6
export const LAST_SOLID = SOLID_COUNT - 1

/** Enough room for the busiest stretch: the truncated cube. */
const MAX_VERTICES = 24

export interface SolidFrame {
  /** Unit-radius positions, three numbers per vertex. */
  positions: Float32Array
  /** How visible each vertex is. Points that only exist mid-change fade out at rest. */
  vertexWeights: Float32Array
  vertexCount: number
  /** Vertex index pairs. */
  edges: readonly (readonly [number, number])[]
  /** How visible each edge is, for the ones that flatten into a face at rest. */
  edgeWeights: Float32Array
}

interface Family {
  vertexCount: number
  edges: readonly (readonly [number, number])[]
  place: (t: number, frame: SolidFrame) => void
}

type Vec = readonly [number, number, number]

const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

const distanceSq = (a: Vec, b: Vec) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

/** The pairs of points that sit as close together as any two do: a regular solid's edges. */
function shortestPairs(points: readonly Vec[]): [number, number][] {
  let shortest = Number.POSITIVE_INFINITY
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) shortest = Math.min(shortest, distanceSq(points[i], points[j]))
  }
  const pairs: [number, number][] = []
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (distanceSq(points[i], points[j]) < shortest * 1.001) pairs.push([i, j])
    }
  }
  return pairs
}

/** The twelve points (0, ±a, ±b) and their two rotations, as sign and axis tables. */
const ROOF_POINTS = [0, 1, 2].flatMap((axis) =>
  [1, -1].flatMap((signB) => [1, -1].map((signA) => ({ axis, signA, signB }))),
)
const roofPoint = (index: number, a: number, b: number): Vec => {
  const { axis, signA, signB } = ROOF_POINTS[index]
  const point: [number, number, number] = [0, 0, 0]
  point[(axis + 1) % 3] = signA * a
  point[(axis + 2) % 3] = signB * b
  return point
}
/** Points 2k and 2k+1 differ only in the sign of `a`, so they are the two ends of a ridge. */
const isRidge = (i: number, j: number) => i >> 1 === j >> 1

const setPosition = (frame: SolidFrame, index: number, point: Vec) => {
  frame.positions[index * 3] = point[0]
  frame.positions[index * 3 + 1] = point[1]
  frame.positions[index * 3 + 2] = point[2]
}

/**
 * Cuts the corners off a solid that has three edges at each corner. At 0 it is
 * the solid itself; at 0.5 the cuts meet in the middle of every edge.
 */
function truncation(corners: readonly Vec[]): Family {
  const sides = shortestPairs(corners)
  const edges: [number, number][] = sides.map((_, i) => [i * 2, i * 2 + 1])
  for (let corner = 0; corner < corners.length; corner++) {
    const cuts = sides.flatMap(([a, b], i) => (a === corner ? [i * 2] : b === corner ? [i * 2 + 1] : []))
    for (let i = 0; i < cuts.length; i++) {
      for (let j = i + 1; j < cuts.length; j++) edges.push([cuts[i], cuts[j]])
    }
  }
  return {
    edges,
    place: (t, frame) => {
      sides.forEach(([a, b], i) => {
        const p = corners[a]
        const q = corners[b]
        const at = (u: number): Vec => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u]
        setPosition(frame, i * 2, at(t))
        setPosition(frame, i * 2 + 1, at(1 - t))
      })
      frame.vertexWeights.fill(1)
      frame.edgeWeights.fill(1)
    },
    vertexCount: sides.length * 2,
  }
}

const SIGNS = [1, -1]
const CUBE_CORNERS: Vec[] = SIGNS.flatMap((x) => SIGNS.flatMap((y) => SIGNS.map((z): Vec => [x, y, z])))
const TETRA_CORNERS = CUBE_CORNERS.filter(([x, y, z]) => x * y * z > 0)

const fromTetrahedron = truncation(TETRA_CORNERS)
const fromCube = truncation(CUBE_CORNERS)

/** Octahedron at 0, icosahedron at 1/φ, cuboctahedron at 1. */
const jitterbug: Family = (() => {
  const edges = shortestPairs(ROOF_POINTS.map((_, i) => roofPoint(i, INV_PHI, 1)))
  return {
    edges,
    place: (t, frame) => {
      for (let i = 0; i < 12; i++) setPosition(frame, i, roofPoint(i, t, 1))
      frame.vertexWeights.fill(1)
      // The ridges end up lying flat across the cuboctahedron's square faces
      const ridge = 1 - smooth((t - INV_PHI) / (1 - INV_PHI))
      edges.forEach(([a, b], i) => {
        frame.edgeWeights[i] = isRidge(a, b) ? ridge : 1
      })
    },
    vertexCount: 12,
  }
})()

/** Cube at 0, dodecahedron at 1/φ, by raising a ridge over each face. */
const pyritohedron: Family = (() => {
  const pointsAt = (h: number): Vec[] => [...CUBE_CORNERS, ...ROOF_POINTS.map((_, i) => roofPoint(i, 1 - h * h, 1 + h))]
  const edges = shortestPairs(pointsAt(INV_PHI))
  return {
    edges,
    place: (t, frame) => {
      pointsAt(t).forEach((point, i) => {
        setPosition(frame, i, point)
      })
      const raised = smooth(t / INV_PHI)
      frame.vertexWeights.fill(1, 0, 8)
      frame.vertexWeights.fill(raised, 8, 20)
      edges.forEach(([a, b], i) => {
        frame.edgeWeights[i] = a >= 8 && b >= 8 ? raised : 1
      })
    },
    vertexCount: 20,
  }
})()

/** One stretch per pair of neighbouring solids: which motion, and from where to where. */
const STRETCHES: readonly { family: Family; from: number; to: number }[] = [
  { family: fromTetrahedron, from: 0, to: 0.5 },
  { family: jitterbug, from: 0, to: INV_PHI },
  { family: jitterbug, from: INV_PHI, to: 1 },
  { family: fromCube, from: 0.5, to: 0 },
  { family: pyritohedron, from: 0, to: INV_PHI },
]

export function createSolidFrame(): SolidFrame {
  return {
    edges: [],
    edgeWeights: new Float32Array(36),
    positions: new Float32Array(MAX_VERTICES * 3),
    vertexCount: 0,
    vertexWeights: new Float32Array(MAX_VERTICES),
  }
}

/** Writes the solid at a point on the path into `frame`, scaled to a radius of 1. */
export function shapeSolid(at: number, frame: SolidFrame): SolidFrame {
  const clamped = Math.min(LAST_SOLID, Math.max(0, at))
  const index = Math.min(STRETCHES.length - 1, Math.floor(clamped))
  const { family, from, to } = STRETCHES[index]
  family.place(from + (to - from) * (clamped - index), frame)
  frame.vertexCount = family.vertexCount
  frame.edges = family.edges

  let farthest = 0
  for (let i = 0; i < family.vertexCount; i++) {
    const [x, y, z] = [frame.positions[i * 3], frame.positions[i * 3 + 1], frame.positions[i * 3 + 2]]
    farthest = Math.max(farthest, x * x + y * y + z * z)
  }
  const scale = 1 / Math.sqrt(farthest)
  for (let i = 0; i < family.vertexCount * 3; i++) frame.positions[i] *= scale
  return frame
}
