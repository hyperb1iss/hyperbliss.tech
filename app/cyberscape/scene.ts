// app/cyberscape/scene.ts
//
// What exists in the band and how it moves. No canvas and no DOM in here, so
// the whole thing can be stepped in a test. Distances are CSS pixels, times are
// seconds, and every rate is per second, so 30Hz and 120Hz land in the same place.

import { dwell } from './palette'
import { createSolidFrame, LAST_SOLID, type SolidFrame, shapeSolid } from './solids'

export interface Light {
  id: number
  x: number
  y: number
  /** 0 is far away, 1 is close. Drives size, brightness, speed and parallax. */
  depth: number
  /** Its own place on the colour loop. See `colorOf`. */
  hue: number
  /** Leftover push from a shockwave, in pixels per second. */
  pushX: number
  pushY: number
  /** How recently something lit it up, 0 to 1. */
  heat: number
  /** Fades in when it arrives and out when it leaves. */
  life: number
  /** Seconds to wait before arriving. */
  delay: number
  leaving: boolean
  /** Where it is on screen this frame, after parallax. */
  sx: number
  sy: number
  /** Set when this light is the lamp inside a wireframe solid. */
  solid?: Solid
}

export interface Solid {
  /** Which way it is crossing the band, and how fast it is going right now. */
  direction: 1 | -1
  speed: number
  /** Its own rhythm for swinging nearer and further, and up and down. */
  swing: number
  phase: number
  size: number
  radius: number
  /** Position on the path of solids, and the whole number it is heading for. */
  at: number
  from: number
  to: number
  changing: number
  heading: 1 | -1
  sinceChange: number
  patience: number
  turnX: number
  turnY: number
  /** Extra spin left over from the pointer brushing past, in radians per second. */
  tumbleX: number
  tumbleY: number
  frame: SolidFrame
}

export interface Link {
  a: Light
  b: Light
  strength: number
  wanted: boolean
  /** What is left of the last pulse to run along it, and that pulse's colour. */
  heat: number
  color: number
}

export interface Pulse {
  from: Light
  to: Light
  link: Link
  travelled: number
  hops: number
  /** The colour of the light that sent it, which it keeps all the way. */
  color: number
}

export interface Wave {
  x: number
  y: number
  age: number
  radius: number
  reach: number
  color: number
}

/** An area with words in it, in band pixels. Lights flow around it. */
export interface Zone {
  left: number
  top: number
  width: number
  height: number
}

export interface Pointer {
  over: boolean
  x: number
  y: number
  /** How far it has moved since the last step, for spinning solids it brushes past. */
  flickX: number
  flickY: number
}

export interface Magnet {
  x: number
  y: number
  halfWidth: number
  target: number
  strength: number
}

/** The space there is to work with. */
export interface Band {
  width: number
  height: number
  zones: readonly Zone[]
}

export interface Scene extends Band {
  /** Scene time. Runs slower while nobody is watching. */
  clock: number
  /** 1 is wide awake; it eases down to CALM after a while without a pointer. */
  energy: number
  idleFor: number
  lights: Light[]
  links: Map<number, Link>
  pulses: Pulse[]
  waves: Wave[]
  pointer: Pointer
  magnet: Magnet
  cameraX: number
  cameraY: number
  scroll: number
  untilPulse: number
  density: number
  nextId: number
}

const LINK_REACH = 150
export const PULSE_TAIL = 34
const PULSE_SPEED = 190
const PULSE_HOPS = 7
const MAX_PULSES = 12

const MARGIN_X = 90
const MARGIN_Y = 34
const PIXELS_PER_LIGHT = 5400
const PERSONAL_SPACE = 72
/** Lights further apart in depth than this are never linked, which leaves gaps in the web. */
const LINK_DEPTH = 0.42
/** The least room lights leave around words. Nearer ones leave more, so they never line up. */
const ZONE_MARGIN = 8

const CALM = 0.65
const CALM_AFTER = 20
const CHANGE_SECONDS = 2.4
/** Each light travels from cyan to pink in this many seconds. */
const COLOR_JOURNEY = 20
const WAVE_SECONDS = 1.5
const IGNITION_SECONDS = 1.1
const MAX_ID = 1 << 20

/** Mixed so no two neighbours match. A band shows as many of these as it has room for. */
const SOLIDS = [
  { size: 40, start: 5 },
  { size: 24, start: 1 },
  { size: 34, start: 3 },
  { size: 21, start: 0 },
  { size: 38, start: 2 },
  { size: 27, start: 4 },
  { size: 31, start: 1 },
] as const

const solidCount = (width: number) => (width < 600 ? 2 : width < 1100 ? 3 : width < 1900 ? 5 : 7)

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
/** The fraction of a gap to close this step, for something that settles in about `seconds`. */
const settle = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds)

const linkKey = (a: Light, b: Light) => (a.id < b.id ? a.id * MAX_ID + b.id : b.id * MAX_ID + a.id)

/** Steps of the golden ratio: consecutive colours land far apart, and any run of them is balanced. */
const hueFor = (id: number) => (id * 0.618034) % 1

/**
 * A light's colour now, as a position on the loop. They all drift, each from its
 * own start, so the mix on screen never leans toward one colour.
 */
export const colorOf = (scene: Scene, hue: number) => dwell(hue + scene.clock / (COLOR_JOURNEY * 2))

export function createScene({ width, height, zones }: Band): Scene {
  const scene: Scene = {
    cameraX: 0,
    cameraY: 0,
    clock: 0,
    density: 1,
    energy: 1,
    height,
    idleFor: 0,
    lights: [],
    links: new Map(),
    magnet: { halfWidth: 0, strength: 0, target: 0, x: 0, y: 0 },
    nextId: 1,
    pointer: { flickX: 0, flickY: 0, over: false, x: 0, y: 0 },
    pulses: [],
    scroll: 0,
    untilPulse: IGNITION_SECONDS + 0.4,
    waves: [],
    width,
    zones,
  }
  populate(scene)
  // The band lights up outward from the logo
  for (const light of scene.lights) light.delay = Math.max(0, light.x / width) * IGNITION_SECONDS
  return scene
}

function addLight(scene: Scene, x: number, y: number, depth: number): Light {
  const id = scene.nextId++
  const light: Light = {
    delay: 0,
    depth,
    heat: 0,
    hue: hueFor(id),
    id,
    leaving: false,
    life: 0,
    pushX: 0,
    pushY: 0,
    sx: x,
    sy: y,
    x,
    y,
  }
  scene.lights.push(light)
  return light
}

/** A new free light in whichever of a few random spots has the most room around it. */
function scatter(scene: Scene): Light {
  let best = { room: -1, x: 0, y: 0 }
  for (let i = 0; i < 8; i++) {
    const x = -MARGIN_X + Math.random() * (scene.width + MARGIN_X * 2)
    const y = -MARGIN_Y + Math.random() * (scene.height + MARGIN_Y * 2)
    let room = Number.POSITIVE_INFINITY
    for (const other of scene.lights) room = Math.min(room, (other.x - x) ** 2 + (other.y - y) ** 2)
    if (room > best.room) best = { room, x, y }
  }
  return addLight(scene, best.x, best.y, Math.random())
}

/** Brings the number of lights and solids in line with the size of the band. */
export function populate(scene: Scene): void {
  const solids = scene.lights.filter((light) => light.solid && !light.leaving)
  const room = solidCount(scene.width)
  for (let i = room; i < solids.length; i++) solids[i].leaving = true
  for (let i = solids.length; i < room; i++) {
    const { size, start } = SOLIDS[i]
    const x = ((i * 0.618034 + 0.42) % 1) * scene.width
    addLight(scene, x, scene.height / 2, 0.5).solid = {
      at: start,
      changing: 1,
      direction: i % 2 === 0 ? 1 : -1,
      frame: shapeSolid(start, createSolidFrame()),
      from: start,
      heading: start === LAST_SOLID ? -1 : 1,
      patience: 6 + i * 2.3,
      phase: i * 2.4,
      radius: size,
      sinceChange: 0,
      size,
      speed: 0,
      swing: 0.2 + ((i * 0.37) % 1) * 0.14,
      to: start,
      tumbleX: 0,
      tumbleY: 0,
      turnX: i * 1.3,
      turnY: i * 0.8,
    }
  }

  const area = (scene.width + MARGIN_X * 2) * (scene.height + MARGIN_Y * 2)
  const wanted = Math.round(clamp((area / PIXELS_PER_LIGHT) * scene.density, 12, 140))
  const free = scene.lights.filter((light) => !light.solid && !light.leaving)
  for (let i = free.length; i < wanted; i++) scatter(scene)
  for (let i = wanted; i < free.length; i++) free[i].leaving = true
}

export function resizeScene(scene: Scene, band: Band): void {
  const scaleX = band.width / scene.width
  const scaleY = band.height / scene.height
  for (const light of scene.lights) {
    light.x *= scaleX
    light.y *= scaleY
  }
  Object.assign(scene, band)
  populate(scene)
}

/** Sends a ring of light out from a point. */
export function strike(scene: Scene, x: number, y: number): void {
  if (scene.waves.length >= 3) scene.waves.shift()
  const reach = Math.max(x, scene.width - x) + 60
  scene.waves.push({ age: 0, color: hueFor(scene.nextId++), radius: 0, reach, x, y })
  scene.idleFor = 0
}

/** Starts a solid turning into its neighbour on the path. Does nothing if it is already on its way. */
export function changeSolid(solid: Solid): void {
  if (solid.changing < 1) return
  if (solid.to + solid.heading > LAST_SOLID || solid.to + solid.heading < 0)
    solid.heading = solid.heading === 1 ? -1 : 1
  solid.from = solid.to
  solid.to += solid.heading
  solid.changing = 0
  solid.sinceChange = 0
}

function moveSolid(scene: Scene, light: Light, solid: Solid, dt: number, moving: number): void {
  // Swinging nearer and further lets them pass in front of and behind each other
  light.depth = 0.5 + 0.45 * Math.sin(scene.clock * solid.swing + solid.phase)
  const size = solid.size * (0.6 + light.depth * 0.7) * clamp(scene.height / 110, 0.85, 1.5)
  solid.radius += (size - solid.radius) * settle(dt, 0.25)

  // The pointer draws them in. Brushing past one spins it like a globe and
  // barely moves it: anything stronger clears the band in a few swipes
  const { pointer } = scene
  let near = 0
  if (pointer.over) {
    near = lean(light, pointer.x, pointer.y, 230, solid.radius + 14, 30 * dt)
    if (Math.hypot(pointer.x - light.sx, pointer.y - light.sy) < solid.radius + 20) {
      solid.tumbleY = clamp(solid.tumbleY + pointer.flickX * 0.05, -7, 7)
      solid.tumbleX = clamp(solid.tumbleX - pointer.flickY * 0.05, -7, 7)
      light.pushX = clamp(light.pushX + pointer.flickX * 0.3, -40, 40)
    }
  }
  const slowing = Math.exp(-dt / 0.9)
  solid.tumbleX *= slowing
  solid.tumbleY *= slowing

  // Nobody can see one behind the logo or the nav, so it does not dawdle there
  const hidden = scene.zones.some(({ left, width }) => light.x > left && light.x < left + width)
  const cruise = (hidden ? 90 : (20 + light.depth * 26) * (1 - near * 0.8)) * solid.direction
  solid.speed += (cruise - solid.speed) * settle(dt, 0.9)
  light.x += solid.speed * moving + light.pushX * dt
  const sway = Math.max(6, scene.height / 2 - solid.radius * 0.7)
  const y = scene.height / 2 + Math.sin(scene.clock * solid.swing * 1.8 + solid.phase * 2.1) * sway
  light.y += (y - light.y) * settle(dt, 0.9) + light.pushY * dt

  const edge = solid.radius + 24
  if (light.x < -edge || light.x > scene.width + edge) {
    light.x = light.x < 0 ? scene.width + edge : -edge
    light.life = 0
  }

  const spin = moving * (1 + light.heat * 2.2)
  solid.turnY += 0.42 * spin * solid.direction + solid.tumbleY * dt
  solid.turnX += (0.14 + solid.swing * 0.5) * spin + solid.tumbleX * dt

  solid.sinceChange += moving
  if (solid.changing < 1) {
    solid.changing = Math.min(1, solid.changing + dt / CHANGE_SECONDS)
    solid.at = solid.from + (solid.to - solid.from) * ease(solid.changing)
    shapeSolid(solid.at, solid.frame)
  } else if (solid.sinceChange > solid.patience) {
    changeSolid(solid)
    solid.patience = 9 + Math.random() * 6
  }
}

function moveFree(scene: Scene, light: Light, dt: number, moving: number): void {
  // One slow current carries the whole field, left to right, so nothing jitters
  const pace = 0.4 + light.depth * 1.5
  const t = scene.clock
  const flowX = 10 + 8 * Math.sin(light.y / 40 + t * 0.31 + light.x / 260)
  const flowY = 6 * Math.sin(light.x / 180 - t * 0.27) + 4 * Math.cos(light.x / 73 + t * 0.19)
  light.x += flowX * pace * moving + light.pushX * dt
  light.y += flowY * pace * moving + light.pushY * dt

  const spanX = scene.width + MARGIN_X * 2
  const spanY = scene.height + MARGIN_Y * 2
  const wrappedX = light.x < -MARGIN_X ? spanX : light.x > scene.width + MARGIN_X ? -spanX : 0
  const wrappedY = light.y < -MARGIN_Y ? spanY : light.y > scene.height + MARGIN_Y ? -spanY : 0
  if (wrappedX || wrappedY) {
    light.x += wrappedX
    light.y += wrappedY
    light.life = 0
  }

  const margin = ZONE_MARGIN + light.depth * 16
  for (const zone of scene.zones) {
    const above = light.y - zone.top + margin
    const below = zone.top + zone.height + margin - light.y
    const beside = light.x < zone.left - margin || light.x > zone.left + zone.width + margin
    if (above <= 0 || below <= 0 || beside) continue
    light.y += (above < below ? -1 : 1) * 38 * dt
  }

  const { pointer, magnet } = scene
  if (pointer.over) lean(light, pointer.x, pointer.y, 210, 54, 26 * dt)
  if (magnet.strength > 0.01) {
    const near = lean(light, magnet.x, magnet.y, 210, magnet.halfWidth + 16, 46 * magnet.strength * dt)
    light.heat = Math.max(light.heat, near * magnet.strength * 0.7)
  }
}

/** Drifts a light toward a point, stopping `rest` pixels short. Returns how near it is, 0 to 1. */
function lean(light: Light, x: number, y: number, reach: number, rest: number, by: number): number {
  const dx = x - light.x
  const dy = y - light.y
  const distance = Math.hypot(dx, dy)
  if (distance >= reach || distance === 0) return 0
  const near = 1 - distance / reach
  if (distance > rest) {
    const amount = Math.min(distance - rest, near * by)
    light.x += (dx / distance) * amount
    light.y += (dy / distance) * amount
  }
  return near
}

/** Solids that meet at about the same depth bounce: both light up, change, and turn back. */
function bump(a: Light, solidA: Solid, b: Light, solidB: Solid): void {
  if (Math.abs(a.depth - b.depth) > 0.3) return
  const dx = b.x - a.x
  const dy = b.y - a.y
  const distance = Math.hypot(dx, dy)
  if (distance === 0 || distance > (solidA.radius + solidB.radius) * 0.9) return
  const toB = dx < 0 ? -1 : 1
  if (solidA.direction !== toB && solidB.direction === toB) return
  solidA.direction = toB === 1 ? -1 : 1
  solidB.direction = toB
  for (const [light, solid, way] of [
    [a, solidA, -1],
    [b, solidB, 1],
  ] as const) {
    light.pushX += (dx / distance) * 60 * way
    light.pushY += (dy / distance) * 40 * way
    light.heat = 1
    changeSolid(solid)
  }
}

/** Keeps lights from bunching up, and out of the space a solid turns in. */
function spreadOut(scene: Scene, dt: number): void {
  const { lights } = scene
  for (let i = 0; i < lights.length; i++) {
    const a = lights[i]
    for (let j = i + 1; j < lights.length; j++) {
      const b = lights[j]
      if (a.solid && b.solid) {
        bump(a, a.solid, b, b.solid)
        continue
      }
      const room = Math.max(a.solid ? a.solid.radius + 18 : 0, b.solid ? b.solid.radius + 18 : 0, PERSONAL_SPACE)
      const dx = b.x - a.x
      const dy = b.y - a.y
      if (Math.abs(dx) >= room || Math.abs(dy) >= room) continue
      const distance = Math.hypot(dx, dy)
      if (distance >= room || distance === 0) continue
      const push = (1 - distance / room) * (a.solid || b.solid ? 70 : 26) * dt
      const [x, y] = [(dx / distance) * push, (dy / distance) * push]
      if (!a.solid) {
        a.x -= x
        a.y -= y
      }
      if (!b.solid) {
        b.x += x
        b.y += y
      }
    }
  }
}

/**
 * Two lights are linked when no third light sits inside the circle between
 * them (a Gabriel graph). It gives a clean mesh whose lines never cross.
 */
function linkUp(scene: Scene, dt: number): void {
  const { lights, links } = scene
  for (const link of links.values()) link.wanted = false

  for (let i = 0; i < lights.length; i++) {
    const a = lights[i]
    if (a.leaving || a.life < 0.05) continue
    for (let j = i + 1; j < lights.length; j++) {
      const b = lights[j]
      if (b.leaving || b.life < 0.05 || (a.solid && b.solid)) continue
      if (!a.solid && !b.solid && Math.abs(a.depth - b.depth) > LINK_DEPTH) continue
      const dx = b.sx - a.sx
      const dy = b.sy - a.sy
      const reach = LINK_REACH * LINK_REACH
      const distanceSq = dx * dx + dy * dy
      if (distanceSq > reach) continue
      const midX = a.sx + dx / 2
      const midY = a.sy + dy / 2
      const blocked = lights.some(
        (c) =>
          c !== a &&
          c !== b &&
          !c.leaving &&
          c.life >= 0.05 &&
          (c.sx - midX) ** 2 + (c.sy - midY) ** 2 < distanceSq / 4,
      )
      if (blocked) continue
      const key = linkKey(a, b)
      const link = links.get(key)
      if (link) link.wanted = true
      else links.set(key, { a, b, color: 0, heat: 0, strength: 0, wanted: true })
    }
  }

  const rise = settle(dt, 0.45)
  const fall = settle(dt, 0.25)
  const cooling = Math.exp(-dt / 0.7)
  for (const [key, link] of links) {
    link.strength += ((link.wanted ? 1 : 0) - link.strength) * (link.wanted ? rise : fall)
    link.heat *= cooling
    const stretched = Math.hypot(link.b.sx - link.a.sx, link.b.sy - link.a.sy) > LINK_REACH * 1.6
    if (stretched || (!link.wanted && link.strength < 0.02)) links.delete(key)
  }
}

const isOnStage = (scene: Scene, light: Light) =>
  light.life > 0.5 && light.sx > 0 && light.sx < scene.width && light.sy > 0 && light.sy < scene.height

/** How visible a link is at its current length: whole up close, gone at full stretch. */
export const linkSlack = ({ a, b }: Link) =>
  clamp((LINK_REACH - Math.hypot(b.sx - a.sx, b.sy - a.sy)) / (LINK_REACH * 0.4), 0, 1)

/** A way onward from a light that people can see, never straight back. */
function wayOnward(scene: Scene, from: Light, cameFrom?: Light): Link | undefined {
  const ways: Link[] = []
  for (const link of scene.links.values()) {
    if (!link.wanted || link.strength < 0.5 || (link.a !== from && link.b !== from)) continue
    const next = link.a === from ? link.b : link.a
    if (next !== cameFrom && isOnStage(scene, next) && linkSlack(link) > 0.3) ways.push(link)
  }
  return ways[Math.floor(Math.random() * ways.length)]
}

function sendPulse(scene: Scene, from: Light, hops: number, color: number, cameFrom?: Light): void {
  const link = wayOnward(scene, from, cameFrom)
  if (!link || scene.pulses.length >= MAX_PULSES) return
  scene.pulses.push({ color, from, hops, link, to: link.a === from ? link.b : link.a, travelled: 0 })
}

function nearestLight(scene: Scene, x: number, y: number): Light | undefined {
  let nearest: Light | undefined
  let best = Number.POSITIVE_INFINITY
  for (const light of scene.lights) {
    if (light.solid || !isOnStage(scene, light)) continue
    const distance = (light.sx - x) ** 2 + (light.sy - y) ** 2
    if (distance < best) {
      best = distance
      nearest = light
    }
  }
  return nearest
}

function movePulses(scene: Scene, dt: number, moving: number): void {
  scene.untilPulse -= moving
  if (scene.untilPulse <= 0) {
    const { pointer } = scene
    scene.untilPulse = pointer.over ? 0.35 : 0.35 + Math.random() * 0.5
    const from = pointer.over
      ? nearestLight(scene, pointer.x, pointer.y)
      : nearestLight(scene, Math.random() * scene.width, Math.random() * scene.height)
    if (from) {
      from.heat = 1
      sendPulse(scene, from, PULSE_HOPS, from.hue)
    }
  }

  for (let i = scene.pulses.length - 1; i >= 0; i--) {
    const pulse = scene.pulses[i]
    const length = Math.hypot(pulse.to.sx - pulse.from.sx, pulse.to.sy - pulse.from.sy)
    pulse.travelled += PULSE_SPEED * dt
    if (!scene.links.has(linkKey(pulse.from, pulse.to))) {
      scene.pulses.splice(i, 1)
      continue
    }
    pulse.link.heat = 1
    pulse.link.color = pulse.color
    if (pulse.travelled < length) continue
    scene.pulses.splice(i, 1)
    pulse.to.heat = 1
    // A pulse that reaches a solid is spent on it: the solid lights up and changes
    if (pulse.to.solid) changeSolid(pulse.to.solid)
    else if (pulse.hops > 1) sendPulse(scene, pulse.to, pulse.hops - 1, pulse.color, pulse.from)
  }
}

function moveWaves(scene: Scene, dt: number): void {
  for (let i = scene.waves.length - 1; i >= 0; i--) {
    const wave = scene.waves[i]
    const before = wave.radius
    wave.age += dt / WAVE_SECONDS
    if (wave.age >= 1) {
      scene.waves.splice(i, 1)
      continue
    }
    wave.radius = (1 - (1 - wave.age) ** 2.2) * wave.reach
    const power = 1 - wave.age
    for (const light of scene.lights) {
      const dx = light.sx - wave.x
      const dy = light.sy - wave.y
      const distance = Math.hypot(dx, dy)
      if (distance <= before || distance > wave.radius) continue
      light.heat = Math.max(light.heat, 0.45 + power * 0.55)
      if (distance > 0) {
        // Capped, so a flurry of clicks jostles the field instead of emptying it
        const most = light.solid ? 45 : 90
        light.pushX = clamp(light.pushX + (dx / distance) * 80 * power, -most, most)
        light.pushY = clamp(light.pushY + (dy / distance) * 45 * power, -most, most)
      }
      if (light.solid) changeSolid(light.solid)
    }
  }
}

/** Moves everything forward by `seconds`. */
export function stepScene(scene: Scene, seconds: number): void {
  const dt = clamp(seconds, 0, 0.1)
  scene.idleFor += dt
  const calm = scene.idleFor > CALM_AFTER && scene.waves.length === 0
  scene.energy += ((calm ? CALM : 1) - scene.energy) * settle(dt, 1.8)
  const moving = dt * scene.energy
  scene.clock += moving

  const { pointer, magnet } = scene
  const towardX = pointer.over ? (pointer.x / scene.width) * 2 - 1 : 0
  const towardY = pointer.over ? (pointer.y / scene.height) * 2 - 1 : 0
  const look = settle(dt, 0.45)
  scene.cameraX += (Math.sin(scene.clock * 0.24) * 14 - towardX * 22 - scene.cameraX) * look
  scene.cameraY += (Math.sin(scene.clock * 0.17 + 1.3) * 4 - towardY * 7 - scene.cameraY) * look
  scene.scroll *= Math.exp(-dt / 0.35)
  magnet.strength += (magnet.target - magnet.strength) * settle(dt, 0.22)

  moveWaves(scene, dt)
  const cooling = Math.exp(-dt / 0.55)
  const slowing = Math.exp(-dt / 0.5)
  for (let i = scene.lights.length - 1; i >= 0; i--) {
    const light = scene.lights[i]
    if (light.delay > 0) light.delay -= dt
    else light.life = clamp(light.life + (light.leaving ? -dt / 0.4 : dt / 0.7), 0, 1)
    if (light.leaving && light.life <= 0) {
      scene.lights.splice(i, 1)
      continue
    }
    light.heat *= cooling
    light.pushX *= slowing
    light.pushY *= slowing
    if (light.solid) moveSolid(scene, light, light.solid, dt, moving)
    else moveFree(scene, light, dt, moving)
  }
  spreadOut(scene, dt)
  pointer.flickX = 0
  pointer.flickY = 0

  // Near things slide further than far ones when the camera or the page moves
  for (const light of scene.lights) {
    light.sx = light.x + scene.cameraX * (light.depth - 0.35) * 1.6
    light.sy = light.y + scene.cameraY * (light.depth - 0.35) * 1.6 - scene.scroll * (0.25 + light.depth * 0.75)
  }

  linkUp(scene, dt)
  movePulses(scene, dt, moving)
}
