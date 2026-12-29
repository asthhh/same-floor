import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Lesson, School } from '../core/types.ts'
import { COLOURS, building } from './building.ts'
import { GAP, HALL, STAIR, along, door, foot, layout, length, seat, way, type Layout, type Point } from './layout.ts'

const PER_CLASS = 12
const WALK = 2.6
/** From where the building is seen at first. */
const SPIN = -0.4
const TILT = 0.53

export interface Scene {
  school: School
  /** Lessons of the person who can't take the stairs, and the classes they belong to. */
  mine: ReadonlySet<string>
  myClasses: ReadonlySet<string>
  /** Lesson to room, when a plan is shown. */
  moved: ReadonlyMap<string, string> | null
  /** Classes that give up a room in the plan. */
  givers: ReadonlySet<string>
  /** The person can take the stairs, only not often. */
  climbs: boolean
  /** What to write next to somebody who stays behind. */
  alone: string
}

interface Walker {
  path: Point[]
  far: number
  delay: number
  at: Point
  to: Point
  lane: number
  hidden: boolean
}

/** A little sculpted school with everybody in it. Knows nothing about planning; it only shows. */
export class Model {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-10, 10, 10, -10, -100, 200)
  private house: THREE.Group | null = null
  private pegs: THREE.InstancedMesh | null = null
  private spotsUnder: THREE.InstancedMesh | null = null
  private readonly me: THREE.Mesh
  private readonly ring: THREE.Mesh
  private route: THREE.Mesh | null = null
  private readonly tiles = new THREE.Group()
  private l!: Layout
  private s!: Scene
  private walkers: Walker[] = []
  private who: { cls: string; half: number }[] = []
  private readonly plates = new Map<string, HTMLElement>()
  /** Where each plate is on the screen. */
  private readonly spots = new Map<string, [x: number, y: number]>()
  /** The words next to somebody who stays behind. */
  private readonly alone = document.createElement('p')
  private byClass = new Map<string, (Lesson | undefined)[]>()
  private myTimes: (Lesson | undefined)[] = []
  private day = 0
  private period = 0
  private clock = -1
  private last = 0
  private frame = 0
  private dirty = true
  private spin = SPIN
  private tilt = TILT
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)')
  private arrived: (() => void) | null = null
  private readonly canvas: HTMLCanvasElement
  private readonly labels: HTMLElement
  private readonly watch: ResizeObserver
  /** Called with the room when its number plate is clicked. */
  onRoom: (room: string) => void = () => {}

  constructor(canvas: HTMLCanvasElement, labels: HTMLElement) {
    this.canvas = canvas
    this.labels = labels
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    const sun = new THREE.DirectionalLight('#fff8ea', 2)
    sun.position.set(-3, 9, 5)
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#9fbab0', 1.9), sun, this.tiles)

    this.me = new THREE.Mesh(peg().scale(1.5, 1.5, 1.5), new THREE.MeshLambertMaterial({ color: COLOURS.yellow, emissive: '#7a5200', emissiveIntensity: 0.35 }))
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 8, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: COLOURS.brick, transparent: true }))
    this.scene.add(this.me, this.ring)

    this.drag()
    this.watch = new ResizeObserver(() => this.fit())
    this.watch.observe(canvas)
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.watch.disconnect()
    this.labels.replaceChildren()
    this.renderer.dispose()
  }

  /** A new school, another person in it, or a plan. With `walk` everybody walks to where they are now. */
  show(s: Scene, walk = false) {
    const newRooms = this.s?.school.rooms !== s.school.rooms
    this.s = s
    if (newRooms) this.build()
    this.alone.innerHTML = '<span></span>'
    this.alone.firstElementChild!.textContent = s.alone
    this.index()
    this.paint()
    if (walk && !newRooms) void this.go(this.day, this.period)
    else this.place()
  }

  private build() {
    this.l = layout(this.s.school)
    if (this.house) {
      this.scene.remove(this.house)
      this.house.traverse(o => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose()
      })
    }
    this.house = building(this.l)
    this.scene.add(this.house)

    this.alone.className = 'alone'
    this.labels.replaceChildren(this.alone)
    this.plates.clear()
    this.spots.clear()
    for (const id of this.l.places.keys()) {
      const e = document.createElement('button')
      e.type = 'button'
      e.tabIndex = -1
      e.className = 'spot'
      e.innerHTML = '<b class="plate"></b><i></i>'
      e.firstElementChild!.textContent = id
      e.onclick = () => this.onRoom(id)
      this.labels.append(e)
      this.plates.set(id, e)
    }
    this.fit()
  }

  /** Who sits where at every hour. */
  private index() {
    const { school, mine } = this.s
    const P = school.periods
    this.byClass = new Map()
    this.myTimes = []
    const slot = (key: string) => {
      let a = this.byClass.get(key)
      if (!a) this.byClass.set(key, (a = []))
      return a
    }
    const parts = new Map<string, string[]>()
    for (const l of school.lessons) {
      for (let i = 0; i < l.span; i++) {
        const t = l.day * P + l.period + i
        if (mine.has(l.id)) this.myTimes[t] = l
        // Some schools don't name classes, only teachers; then the teacher's group walks as one.
        for (const c of l.classes.length ? l.classes : l.teachers) {
          if (!l.part) slot(`${c}|0`)[t] = slot(`${c}|1`)[t] = l
          else {
            const k = `${c} ${t}`
            const seen = parts.get(k) ?? []
            if (!seen.includes(l.id)) parts.set(k, [...seen, l.id])
            slot(`${c}|${Math.min(1, parts.get(k)!.indexOf(l.id))}`)[t] = l
          }
        }
      }
    }
    const classes = [...new Set([...this.byClass.keys()].map(k => k.split('|')[0]))]
    this.who = classes.flatMap(cls => Array.from({ length: PER_CLASS }, (_, i) => ({ cls, half: i < PER_CLASS / 2 ? 0 : 1 })))

    if (!this.pegs || this.pegs.count !== this.who.length) {
      if (this.pegs) {
        this.scene.remove(this.pegs)
        this.pegs.dispose()
      }
      this.pegs = new THREE.InstancedMesh(peg(), new THREE.MeshLambertMaterial(), this.who.length)
      this.pegs.frustumCulled = false
      if (this.spotsUnder) {
        this.scene.remove(this.spotsUnder)
        this.spotsUnder.dispose()
      }
      // A dark spot under everybody's feet is all the shadow a small figure needs.
      this.spotsUnder = new THREE.InstancedMesh(new THREE.CircleGeometry(0.19, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: COLOURS.ink, transparent: true, opacity: 0.2, depthWrite: false }), this.who.length + 1)
      this.spotsUnder.frustumCulled = false
      this.scene.add(this.pegs, this.spotsUnder)
    }
  }

  private paint() {
    const c = new THREE.Color()
    const rest = ['#a8bab3', '#97aca6', '#bdb8a6']
    this.who.forEach((w, i) => {
      c.set(this.s.myClasses.has(w.cls) ? COLOURS.deep : this.s.moved && this.s.givers.has(w.cls) ? '#1d4f91' : rest[hash(w.cls) % 3])
      this.pegs!.setColorAt(i, c)
    })
    if (this.pegs!.instanceColor) this.pegs!.instanceColor.needsUpdate = true
  }

  private roomOf(l: Lesson): string | null {
    return this.s.moved?.get(l.id) ?? l.room
  }

  private spot(l: Lesson | undefined, n: number): Point | null {
    const id = l && this.roomOf(l)
    const p = id ? this.l.places.get(id) : undefined
    return p ? seat(p, n) : null
  }

  /** Where everybody has to be at an hour. Walker 0 is the person; the rest follow `who`. */
  private targets(day: number, period: number): { at: Point; hidden: boolean }[] {
    const t = day * this.s.school.periods + period
    const out = door(this.l)
    const inDay = period >= 0 && period < this.s.school.periods
    const mine = inDay ? this.myTimes[t] : undefined
    const room = mine && this.roomOf(mine)
    const place = room ? this.l.places.get(room) : undefined
    const me: Point = place ? (this.reaches(mine!, room!) ? seat(place, 1) : foot(this.l)) : out
    return [
      { at: me, hidden: !place },
      ...this.who.map((w, i) => {
        const s = inDay ? this.spot(this.byClass.get(`${w.cls}|${w.half}`)?.[t], (i % PER_CLASS) + (this.s.myClasses.has(w.cls) ? 2 : 0)) : null
        return { at: s ?? out, hidden: !s }
      }),
    ]
  }

  private reaches(l: Lesson, room: string): boolean {
    return this.s.climbs || this.s.moved?.has(l.id) === true || this.l.places.get(room)!.room.stepFree
  }

  /** Is the person left behind at the stairs right now? */
  private get waiting(): boolean {
    const l = this.period >= 0 && this.period < this.s.school.periods ? this.myTimes[this.day * this.s.school.periods + this.period] : undefined
    const room = l && this.roomOf(l)
    return !!room && this.l.places.has(room) && !this.reaches(l, room)
  }

  /** Puts everybody in place at once. */
  private place() {
    this.walkers = this.targets(this.day, this.period).map((t, i) => ({ path: [t.at, t.at], far: 0, delay: 0, at: [...t.at], to: t.at, lane: lane(i), hidden: t.hidden }))
    this.clock = -1
    this.arrived?.()
    this.arrived = null
    this.dress()
  }

  /** The bell rings: everybody walks to the next lesson. Resolves when they have arrived. */
  go(day: number, period: number, walk = true): Promise<void> {
    const sameDay = day === this.day
    this.day = day
    this.period = period
    if (!walk || this.calm.matches || !sameDay) {
      this.place()
      return Promise.resolve()
    }
    this.arrived?.()
    const next = this.targets(day, period)
    this.walkers = next.map((t, i) => {
      const w = this.walkers[i]
      const from = w?.to ?? t.at
      const path = way(this.l, from, t.at, lane(i))
      return { path, far: length(path), delay: (hash(`${i}`) % 100) / 100, at: [...from], to: t.at, lane: lane(i), hidden: t.hidden && (w?.hidden ?? true) }
    })
    this.clock = 0
    this.dress()
    return new Promise(done => (this.arrived = done))
  }

  /** Numbers on the doors, the coloured floors and the route of the day. */
  private dress() {
    const { school, mine, moved } = this.s
    const t = this.period < 0 || this.period >= school.periods ? -1 : this.day * school.periods + this.period
    const inside = new Map<string, Lesson[]>()
    for (const l of school.lessons) {
      const start = l.day * school.periods + l.period
      const room = this.roomOf(l)
      if (room && t >= start && t < start + l.span) inside.set(room, [...(inside.get(room) ?? []), l])
    }
    this.tiles.clear()
    for (const [id, e] of this.plates) {
      const here = inside.get(id) ?? []
      const yours = here.some(l => mine.has(l.id))
      const gave = moved !== null && here.some(l => moved.has(l.id) && !mine.has(l.id))
      e.lastElementChild!.textContent = here.flatMap(l => (l.classes.length ? l.classes : l.teachers)).join(' ')
      e.dataset.is = yours ? 'yours' : gave ? 'gave' : here.length ? 'busy' : 'empty'
      if (yours || gave) this.tile(id, yours ? (this.reaches(here.find(l => mine.has(l.id))!, id) ? '#ffd766' : '#e59a84') : '#9db9e0')
    }
    this.tidy()
    this.drawRoute()
    this.dirty = true
  }

  private tile(id: string, colour: string) {
    const p = this.l.places.get(id)!
    const m = new THREE.Mesh(new THREE.BoxGeometry(p.w - 0.1, 0.02, p.d - 0.1), new THREE.MeshLambertMaterial({ color: colour }))
    m.position.set(p.x, p.y + 0.005, p.z)
    this.tiles.add(m)
  }

  private drawRoute() {
    if (this.route) {
      this.scene.remove(this.route)
      this.route.geometry.dispose()
      this.route = null
    }
    const { school } = this.s
    const stops: Point[] = [door(this.l)]
    for (let p = 0; p < school.periods; p++) {
      const l = this.myTimes[this.day * school.periods + p]
      const room = l && this.roomOf(l)
      const place = room ? this.l.places.get(room) : undefined
      if (place) stops.push([place.x, place.y, place.z])
    }
    if (stops.length < 2) return
    stops.push(door(this.l))
    const points: THREE.Vector3[] = []
    for (let i = 1; i < stops.length; i++) {
      for (const q of way(this.l, stops[i - 1], stops[i], 0.15)) {
        const v = new THREE.Vector3(q[0], q[1] + 0.09, q[2])
        if (!points.length || points[points.length - 1].distanceTo(v) > 0.02) points.push(v)
      }
    }
    const path = new THREE.CurvePath<THREE.Vector3>()
    for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i - 1], points[i]))
    this.route = new THREE.Mesh(new THREE.TubeGeometry(path, points.length * 5, 0.05, 6), new THREE.MeshBasicMaterial({ color: '#f0a800' }))
    this.scene.add(this.route)
  }

  private readonly tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    if (!this.s) return
    const wait = this.clock < 0 && this.waiting && !this.calm.matches
    if (this.clock < 0 && !this.dirty && !wait) return
    if (this.clock >= 0) {
      this.clock += dt / WALK
      for (const w of this.walkers) {
        const start = w.delay * 0.22
        const t = Math.min(1, Math.max(0, (this.clock - start) / (1 - start)))
        along(w.path, w.far * t, w.at)
        if (t > 0 && t < 1) w.at[1] += Math.abs(Math.sin(w.far * t * 5)) * 0.045
      }
      if (this.clock >= 1) {
        const end = this.targets(this.day, this.period)
        this.walkers.forEach((w, i) => {
          w.at = [...w.to]
          w.hidden = end[i].hidden
        })
        this.clock = -1
        this.arrived?.()
        this.arrived = null
      }
    }
    this.draw(now)
    this.dirty = this.clock >= 0
  }

  private draw(now: number) {
    const m = new THREE.Matrix4()
    const [me, ...rest] = this.walkers
    rest.forEach((w, i) => {
      const k = w.hidden ? 0 : 1
      m.makeScale(k, k, k).setPosition(w.at[0], w.at[1], w.at[2])
      this.pegs!.setMatrixAt(i, m)
      this.spotsUnder!.setMatrixAt(i, m.setPosition(w.at[0] + 0.05, w.at[1] + 0.02, w.at[2]))
    })
    const k = me.hidden ? 0 : 1.35
    this.spotsUnder!.setMatrixAt(rest.length, m.makeScale(k, k, k).setPosition(me.at[0] + 0.05, me.at[1] + 0.02, me.at[2]))
    this.pegs!.instanceMatrix.needsUpdate = true
    this.spotsUnder!.instanceMatrix.needsUpdate = true
    this.me.visible = !me.hidden
    this.me.position.set(...me.at)
    const wait = this.clock < 0 && this.waiting
    this.ring.visible = !me.hidden && wait
    this.alone.dataset.on = String(this.ring.visible)
    const beat = this.calm.matches ? 0.3 : (now / 1400) % 1
    this.ring.position.set(me.at[0], me.at[1] + 0.03, me.at[2])
    this.ring.scale.setScalar(0.8 + beat * 1.2)
    ;(this.ring.material as THREE.MeshBasicMaterial).opacity = 1 - beat
    this.renderer.render(this.scene, this.camera)
  }

  private aim() {
    const mid = new THREE.Vector3(-0.6, ((this.l.floors.length - 1) * GAP) / 2, 0)
    const dir = new THREE.Vector3(Math.sin(this.spin) * Math.cos(this.tilt), Math.sin(this.tilt), Math.cos(this.spin) * Math.cos(this.tilt))
    this.camera.position.copy(mid).addScaledVector(dir, 60)
    this.camera.lookAt(mid)
    this.camera.updateMatrixWorld()
  }

  private onScreen(x: number, y: number, z: number): [x: number, y: number] {
    const v = new THREE.Vector3(x, y, z).project(this.camera)
    return [((v.x + 1) / 2) * this.canvas.clientWidth, ((1 - v.y) / 2) * this.canvas.clientHeight]
  }

  /** Where two plates would meet, the names of the classes go first, and then the plate of the emptier room. */
  private tidy() {
    const rank = { yours: 0, gave: 1, busy: 2, empty: 3 }
    const all = [...this.plates].map(([id, e]) => {
      e.dataset.fit = 'full'
      return { e, at: this.spots.get(id) ?? [0, 0], rank: rank[e.dataset.is as keyof typeof rank] ?? 3, plate: 0, full: 0, now: 0 }
    })
    for (const a of all) {
      const [plate, name] = a.e.children as unknown as [HTMLElement, HTMLElement]
      a.plate = plate.offsetWidth
      a.full = a.plate + (name.offsetWidth ? name.offsetWidth + 2 : 0)
    }
    all.sort((a, b) => a.rank - b.rank)
    const meets = (a: (typeof all)[number], w: number) => w > 0 && all.some(b => b !== a && b.now > 0 && Math.abs(a.at[0] - b.at[0]) < (w + b.now) / 2 + 2 && Math.abs(a.at[1] - b.at[1]) < 18)
    for (const a of all) a.now = a.rank === 0 ? a.full : meets(a, a.plate) ? 0 : a.plate
    for (const a of all) if (a.now > 0 && !meets(a, a.full)) a.now = a.full
    for (const a of all) a.e.dataset.fit = a.now === 0 ? 'none' : a.now < a.full ? 'plate' : 'full'
  }

  /** Fits the building into the canvas and moves the plates along. */
  private fit() {
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    if (!w || !h || !this.l) return
    this.renderer.setSize(w, h, false)
    this.aim()
    const inv = this.camera.matrixWorldInverse
    let [left, right, top, bottom] = [Infinity, -Infinity, -Infinity, Infinity]
    const roof = (this.l.floors.length - 1) * GAP + 1
    const { stairX, length: long, depth } = this.l
    const corners = [-0.3, roof].flatMap(y => [stairX, long / 2].flatMap(x => [-depth / 2, depth / 2].map(z => [x, y, z])))
    corners.push([stairX - STAIR - 0.1, -0.3, HALL - 1.25], [stairX - STAIR - 0.1, 0, -1.25], [door(this.l)[0], -0.3, 0.6])
    for (const [x, y, z] of corners) {
      const v = new THREE.Vector3(x, y, z).applyMatrix4(inv)
      left = Math.min(left, v.x)
      right = Math.max(right, v.x)
      top = Math.max(top, v.y)
      bottom = Math.min(bottom, v.y)
    }
    const scale = Math.max((right - left) / (w - 72), (top - bottom) / (h - 40))
    const cx = (left + right) / 2
    const cy = (top + bottom) / 2
    Object.assign(this.camera, { left: cx - (w / 2) * scale, right: cx + (w / 2) * scale, top: cy + (h / 2) * scale, bottom: cy - (h / 2) * scale })
    this.camera.updateProjectionMatrix()
    for (const [id, e] of this.plates) {
      const p = this.l.places.get(id)!
      const at = this.onScreen(p.x + p.w * (p.side < 0 ? 0.12 : -0.14), p.y + (p.side < 0 ? 0.74 : -0.02), p.z + (p.side * p.d) / 2)
      this.spots.set(id, at)
      e.style.transform = `translate(${at[0]}px, ${at[1]}px)`
    }
    const [x, y, z] = foot(this.l)
    this.alone.style.transform = `translate(${this.onScreen(x, y + 1.05, z).join('px, ')}px)`
    const size = w / ((this.camera.right - this.camera.left) || 1)
    this.labels.style.setProperty('--unit', `${size}px`)
    this.labels.dataset.small = String(size < 22)
    this.labels.dataset.tiny = String(size < 17)
    this.tidy()
    this.dirty = true
  }

  private drag() {
    let from: { x: number; y: number; spin: number; tilt: number } | null = null
    this.canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') return
      from = { x: e.clientX, y: e.clientY, spin: this.spin, tilt: this.tilt }
      this.canvas.setPointerCapture(e.pointerId)
    })
    this.canvas.addEventListener('pointermove', e => {
      if (!from) return
      this.turn(from.spin - (e.clientX - from.x) / 260, from.tilt + (e.clientY - from.y) / 320)
    })
    this.canvas.addEventListener('pointerup', () => (from = null))
    this.canvas.addEventListener('dblclick', () => this.turn(SPIN, TILT))
  }

  turn(spin: number, tilt: number) {
    this.spin = Math.max(-1.25, Math.min(0.35, spin))
    this.tilt = Math.max(0.3, Math.min(1.1, tilt))
    this.fit()
  }
}

/** A figure like the ones in board games. */
function peg(): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(0.06, 0.125, 0.32, 10).translate(0, 0.16, 0)
  const head = new THREE.SphereGeometry(0.095, 10, 8).translate(0, 0.4, 0)
  return mergeGeometries([body, head])
}

const lane = (i: number) => ((hash(`lane${i}`) % 200) - 100) / 100

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
