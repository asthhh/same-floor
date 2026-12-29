import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CORRIDOR, GAP, HALL, ROOM_DEPTH, STAIR, door, type Layout } from './layout.ts'

export const COLOURS = {
  wall: '#f7faf8',
  paint: '#7fb3a4',
  deep: '#2e6e62',
  floor: '#e9e2d3',
  corridor: '#dbe6e1',
  shade: '#cfc5b0',
  shadeOut: '#bfcfc8',
  slab: '#a9beb6',
  under: '#c3d2cb',
  desk: '#cfa878',
  bench: '#8fa7b3',
  screen: '#2b3b45',
  yellow: '#ffc61a',
  brick: '#b8452b',
  ink: '#14302a',
}

const PAINT = 0.34
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)

/** Collects boxes by colour, so the whole building is a handful of meshes and needs no real shadows. */
class Parts {
  readonly by = new Map<string, THREE.BufferGeometry[]>()
  readonly edges: THREE.BufferGeometry[] = []
  add(colour: string, g: THREE.BufferGeometry, line = false) {
    this.by.set(colour, [...(this.by.get(colour) ?? []), g])
    if (line) this.edges.push(new THREE.EdgesGeometry(g))
  }
  /** A wall painted the way school walls are: colour below, white above. */
  wall(w: number, h: number, d: number, x: number, y: number, z: number) {
    const low = Math.min(PAINT, h)
    this.add(COLOURS.paint, box(w, low, d, x, y + low / 2, z))
    if (h > low) this.add(COLOURS.wall, box(w, h - low, d, x, y + low + (h - low) / 2, z))
    this.edges.push(new THREE.EdgesGeometry(box(w, h, d, x, y + h / 2, z)))
  }
}

export function building(l: Layout): THREE.Group {
  const parts = new Parts()
  const T = 0.07
  const half = l.depth / 2

  for (const { y } of l.floors) {
    parts.add(COLOURS.slab, box(l.length + T * 2, 0.16, l.depth + T * 2, 0, y - 0.1, 0), true)
    parts.add(COLOURS.corridor, box(l.length, 0.02, CORRIDOR, 0, y - 0.01, 0))
    parts.add(COLOURS.shadeOut, box(l.length, 0.006, 0.16, 0, y + 0.003, -CORRIDOR / 2 + 0.11))
    parts.wall(l.length + T * 2, 0.95, T, 0, y, -half - T / 2)
    parts.wall(l.length + T * 2, 0.2, T, 0, y, half + T / 2)
    parts.wall(T, y === 0 ? 0.2 : 0.6, l.depth, l.length / 2 + T / 2, y, 0)
    for (const s of [-1, 1]) parts.wall(T, 0.6, ROOM_DEPTH, -l.length / 2 - T / 2, y, s * (CORRIDOR / 2 + ROOM_DEPTH / 2))
  }

  for (const p of l.places.values()) {
    const left = p.x - p.w / 2
    parts.add(COLOURS.floor, box(p.w - 0.04, 0.02, p.d - 0.04, p.x, p.y - 0.01, p.z))
    // The light comes from the left and from behind; these strips are its shadows, painted on the floor.
    parts.add(COLOURS.shade, box(0.3, 0.006, p.d - 0.06, left + 0.18, p.y + 0.003, p.z))
    parts.add(COLOURS.shade, box(p.w - 0.06, 0.006, p.side < 0 ? 0.34 : 0.2, p.x, p.y + 0.004, p.z - p.d / 2 + (p.side < 0 ? 0.2 : 0.13)))
    if (left > -l.length / 2 + 0.01) parts.wall(T, p.side < 0 ? 0.62 : 0.42, p.d, left, p.y, p.z)
    // The wall to the corridor, with an opening in the middle for the door.
    const z = (p.side * CORRIDOR) / 2
    const h = p.side < 0 ? 0.3 : 0.62
    const gap = 0.62
    const piece = (p.w - gap) / 2
    for (const s of [-1, 1]) parts.wall(piece, h, T, p.x + s * (gap / 2 + piece / 2), p.y, z)
    furnish(parts, p)
  }

  // The staircase: two flights and a landing between every two floors, the first and the last step in yellow.
  const STEPS = 9
  const run = (STAIR - 0.95) / STEPS
  const rise = GAP / 2 / STEPS
  const slope = Math.atan2(GAP / 2, STAIR - 0.95)
  const board = Math.hypot(GAP / 2, STAIR - 0.95)
  parts.add(COLOURS.slab, box(STAIR, 0.16, HALL, l.stairX - STAIR / 2 - T, -0.1, HALL / 2 - 1.25), true)
  parts.add(COLOURS.corridor, box(STAIR - 0.05, 0.02, HALL - 0.06, l.stairX - STAIR / 2 - T, -0.01, HALL / 2 - 1.25))
  l.floors.slice(1).forEach((_, i) => {
    const y = i * GAP
    const middle = l.stairX - 0.3 - (STAIR - 0.95) / 2
    for (const [z, lift, turn] of [[0.62, 0, -slope], [-0.62, GAP / 2, slope]]) {
      const under = new THREE.BoxGeometry(board, 0.1, 1.02).rotateZ(turn).translate(middle, y + lift + GAP / 4 - 0.12, z)
      parts.add(COLOURS.under, under, true)
    }
    for (let s = 0; s < STEPS; s++) {
      const colour = s === 0 || s === STEPS - 1 ? COLOURS.yellow : COLOURS.wall
      parts.add(colour, box(run + 0.02, 0.09, 1.1, l.stairX - 0.3 - run * (s + 0.5), y + rise * (s + 1) - 0.05, 0.62), true)
      parts.add(colour, box(run + 0.02, 0.09, 1.1, l.stairX - STAIR + 0.65 + run * (s + 0.5), y + GAP / 2 + rise * (s + 1) - 0.05, -0.62), true)
    }
    parts.add(COLOURS.wall, box(0.68, 0.1, 2.4, l.stairX - STAIR + 0.32, y + GAP / 2 - 0.05, 0), true)
    // The upper floor reaches out to meet the last step.
    parts.add(COLOURS.wall, box(0.3, 0.1, 2.4, l.stairX - 0.15 - T, y + GAP - 0.07, 0), true)
  })

  // The ramp at the street door. Behind it, the stairs begin.
  const [dx, dy] = door(l)
  const ramp = new THREE.BoxGeometry(2.1, 0.07, 1.2)
  ramp.rotateZ(Math.atan2(dy, 2.1)).translate(l.length / 2 + 1.12, dy / 2 - 0.05, 0)
  parts.add(COLOURS.yellow, ramp, true)
  for (const z of [-0.62, 0.62]) {
    parts.add(COLOURS.deep, bar([l.length / 2 + 0.1, 0.42, z], [dx - 0.4, dy + 0.42, z]))
    parts.add(COLOURS.deep, bar([dx - 0.4, dy, z], [dx - 0.4, dy + 0.42, z]))
  }

  const group = new THREE.Group()
  for (const [colour, geos] of parts.by) {
    group.add(new THREE.Mesh(mergeGeometries(geos.map(g => (g.index ? g.toNonIndexed() : g))), new THREE.MeshLambertMaterial({ color: colour })))
  }
  const lines = new THREE.LineSegments(mergeGeometries(parts.edges), new THREE.LineBasicMaterial({ color: COLOURS.ink, transparent: true, opacity: 0.28 }))
  group.add(lines, soft(l.length + STAIR + 5, l.depth + 5, -STAIR / 2, -0.52))
  return group
}

/** The blurred shadow the whole model throws on the table it stands on. */
function soft(w: number, d: number, x: number, y: number): THREE.Mesh {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')!
  g.filter = 'blur(9px)'
  g.fillStyle = '#14302a'
  g.fillRect(28, 26, 200, 76)
  const m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.3, depthWrite: false })
  return new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, 0), m)
}

function bar(a: [number, number, number], b: [number, number, number]): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a)
  const to = new THREE.Vector3(...b)
  const g = new THREE.CylinderGeometry(0.025, 0.025, from.distanceTo(to), 6)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()))
  const mid = from.add(to).multiplyScalar(0.5)
  return g.translate(mid.x, mid.y, mid.z)
}

function furnish(parts: Parts, p: Layout['places'] extends Map<string, infer P> ? P : never) {
  const { kind } = p.room
  if (kind === 'gym') {
    const line = (w: number, d: number, x: number, z: number) => parts.add(COLOURS.yellow, box(w, 0.012, d, p.x + x, p.y + 0.012, p.z + z))
    const [w, d] = [p.w - 0.7, p.d - 0.6]
    line(w, 0.04, 0, -d / 2)
    line(w, 0.04, 0, d / 2)
    line(0.04, d, -w / 2, 0)
    line(0.04, d, w / 2, 0)
    line(0.04, d, 0, 0)
    return
  }
  const lab = kind.includes('lab')
  const cols = Math.max(2, Math.round(p.w / 0.62) - 1)
  for (let row = 0; row < 3; row++) {
    const z = p.z + (row - 1) * 0.68 - 0.06
    if (lab || kind === 'workshop') {
      parts.add(lab ? COLOURS.bench : COLOURS.desk, box(p.w - 0.8, 0.2, 0.22, p.x, p.y + 0.1, z))
      continue
    }
    for (let c = 0; c < cols; c++) {
      const x = p.x + ((c + 0.5) / cols - 0.5) * (p.w - 0.7)
      parts.add(COLOURS.desk, box(0.4, 0.05, 0.22, x, p.y + 0.2, z))
      parts.add(COLOURS.desk, box(0.34, 0.18, 0.03, x, p.y + 0.09, z))
      if (kind === 'computers') parts.add(COLOURS.screen, box(0.24, 0.18, 0.03, x, p.y + 0.32, z - 0.05))
    }
  }
}
