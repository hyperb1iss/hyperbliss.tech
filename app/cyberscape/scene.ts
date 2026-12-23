// app/cyberscape/scene.ts
//
// What exists in the band and how it moves. No canvas and no DOM in here, so
// the whole thing can be stepped in a test. Distances are CSS pixels, times are
// seconds, and every rate is per second, so 30Hz and 120Hz land in the same place.

import { createSolidFrame, LAST_SOLID, type SolidFrame, shapeSolid } from './solids'

export interface Light {
  id: number
  x: number
  y: number
  /** 0 is far away, 1 is close. Drives size, brightness, speed and parallax. */
  depth: number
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
  /** Where it rests across the open part of the band (0 to 1), and how it bobs. */
  slot: number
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
  frame: SolidFrame
}

export interface Link {
  a: Light
  b: Light
  strength: number
  wanted: boolean
}

export interface Pulse {
  from: Light
  to: Light
  link: Link
  travelled: number
  hops: number
}

export interface Wave {
  x: number
  y: number
  age: number
  radius: number
  reach: number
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
  /** The stretch the solids live in, clear of the logo and the nav. */
  openLeft: number
  openRight: number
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

const LINK_REACH = 124
export const PULSE_TAIL = 34
const PULSE_SPEED = 190
const PULSE_HOPS = 7
const MAX_PULSES = 12

const MARGIN_X = 90
const MARGIN_Y = 34
const PIXELS_PER_LIGHT = 3900
const PERSONAL_SPACE = 62
/** The least room lights leave around words. Nearer ones leave more, so they never line up. */
const ZONE_MARGIN = 8

const CALM = 0.45
const CALM_AFTER = 12
const CHANGE_SECONDS = 2.4
/** Colour travels from cyan to pink in this many seconds. */
const COLOR_JOURNEY = 20
const WAVE_SECONDS = 1.5
const IGNITION_SECONDS = 1.1
const MAX_ID = 1 << 20

/** Where the solids sit and how big they are, picked so no two neighbours match. */
const SOLID_LAYOUTS: Record<number, readonly { slot: number; size: number; start: number }[]> = {
  1: [{ size: 25, slot: 0.5, start: 2 }],
  3: [
    { size: 27, slot: 0.12, start: 4 },
    { size: 38, slot: 0.5, start: 2 },
    { size: 21, slot: 0.88, start: 1 },
  ],
  4: [
    { size: 24, slot: 0.07, start: 1 },
    { size: 39, slot: 0.34, start: 5 },
    { size: 20, slot: 0.63, start: 0 },
    { size: 32, slot: 0.93, start: 3 },
  ],
  6: [
    { size: 24, slot: 0.04, start: 1 },
    { size: 39, slot: 0.22, start: 5 },
    { size: 20, slot: 0.4, start: 0 },
    { size: 34, slot: 0.6, start: 3 },
    { size: 23, slot: 0.79, start: 4 },
    { size: 37, slot: 0.96, start: 2 },
  ],
}

const solidLayout = (open: number) => SOLID_LAYOUTS[open < 420 ? 1 : open < 700 ? 3 : open < 1300 ? 4 : 6]

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
/** The fraction of a gap to close this step, for something that settles in about `seconds`. */
const settle = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds)

const linkKey = (a: Light, b: Light) => (a.id < b.id ? a.id * MAX_ID + b.id : b.id * MAX_ID + a.id)

/** Where a point in the band sits on the colour loop: cyan by the logo, pink by the nav, drifting. */
export const colorAt = (scene: Scene, x: number, depth = 0.5) =>
  (x / scene.width) * 0.48 - 0.05 + scene.clock / (COLOR_JOURNEY * 2) + (depth - 0.5) * 0.06

export function createScene({ width, height, openLeft, openRight, zones }: Band): Scene {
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
    openLeft,
    openRight,
    pointer: { over: false, x: 0, y: 0 },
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
  const light: Light = {
    delay: 0,
    depth,
    heat: 0,
    id: scene.nextId++,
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

const solidHome = (scene: Scene, solid: Solid) => {
  const inset = Math.min(solid.radius + 6, (scene.openRight - scene.openLeft) / 2)
  const left = scene.openLeft + inset
  const right = scene.openRight - inset
  return {
    x: left + (right - left) * solid.slot + Math.sin(scene.clock * 0.13 + solid.phase) * 16,
    y: scene.height / 2 + Math.sin(scene.clock * 0.21 + solid.phase * 1.7) * Math.min(9, scene.height * 0.07),
  }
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
  const layout = solidLayout(scene.openRight - scene.openLeft)
  const solids = scene.lights.filter((light) => light.solid && !light.leaving)
  if (solids.length !== layout.length) {
    for (const light of solids) light.leaving = true
    layout.forEach(({ slot, size, start }, i) => {
      const solid: Solid = {
        at: start,
        changing: 1,
        frame: shapeSolid(start, createSolidFrame()),
        from: start,
        heading: start === LAST_SOLID ? -1 : 1,
        patience: 6 + i * 2.3,
        phase: i * 2.1,
        radius: size,
        sinceChange: 0,
        size,
        slot,
        to: start,
        turnX: i * 1.3,
        turnY: i * 0.8,
      }
      const home = solidHome(scene, solid)
      addLight(scene, home.x, home.y, 0.62).solid = solid
    })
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
  scene.waves.push({ age: 0, radius: 0, reach, x, y })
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
  const target = solid.size * clamp(scene.height / 110, 0.85, 1.45)
  solid.radius += (target - solid.radius) * settle(dt, 0.25)

  const home = solidHome(scene, solid)
  const pull = settle(dt, 0.7)
  light.x += (home.x - light.x) * pull + light.pushX * dt * 0.25
  light.y += (home.y - light.y) * pull + light.pushY * dt * 0.1

  const spin = moving * (1 + light.heat * 2.2)
  solid.turnY += 0.32 * spin
  solid.turnX += 0.17 * spin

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
  const pace = 0.55 + light.depth * 0.75
  const t = scene.clock
  const flowX = 7 + 6 * Math.sin(light.y / 40 + t * 0.31 + light.x / 260)
  const flowY = 4 * Math.sin(light.x / 180 - t * 0.27) + 3 * Math.cos(light.x / 73 + t * 0.19)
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

/** Keeps lights from bunching up, and out of the space a solid turns in. */
function spreadOut(scene: Scene, dt: number): void {
  const { lights } = scene
  for (let i = 0; i < lights.length; i++) {
    const a = lights[i]
    for (let j = i + 1; j < lights.length; j++) {
      const b = lights[j]
      if (a.solid && b.solid) continue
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
      else links.set(key, { a, b, strength: 0, wanted: true })
    }
  }

  const rise = settle(dt, 0.45)
  const fall = settle(dt, 0.25)
  for (const [key, link] of links) {
    link.strength += ((link.wanted ? 1 : 0) - link.strength) * (link.wanted ? rise : fall)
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

function sendPulse(scene: Scene, from: Light, hops: number, cameFrom?: Light): void {
  const link = wayOnward(scene, from, cameFrom)
  if (!link || scene.pulses.length >= MAX_PULSES) return
  scene.pulses.push({ from, hops, link, to: link.a === from ? link.b : link.a, travelled: 0 })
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
    scene.untilPulse = pointer.over ? 0.4 : 0.6 + Math.random() * 0.6
    const from = pointer.over
      ? nearestLight(scene, pointer.x, pointer.y)
      : nearestLight(scene, Math.random() * scene.width, Math.random() * scene.height)
    if (from) {
      from.heat = 1
      sendPulse(scene, from, PULSE_HOPS)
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
    if (pulse.travelled < length) continue
    scene.pulses.splice(i, 1)
    pulse.to.heat = 1
    // A pulse that reaches a solid is spent on it: the solid lights up and changes
    if (pulse.to.solid) changeSolid(pulse.to.solid)
    else if (pulse.hops > 1) sendPulse(scene, pulse.to, pulse.hops - 1, pulse.from)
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
        light.pushX += (dx / distance) * 130 * power
        light.pushY += (dy / distance) * 70 * power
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

  // Near things slide further than far ones when the camera or the page moves
  for (const light of scene.lights) {
    light.sx = light.x + scene.cameraX * (light.depth - 0.35) * 1.6
    light.sy = light.y + scene.cameraY * (light.depth - 0.35) * 1.6 - scene.scroll * (0.25 + light.depth * 0.75)
  }

  linkUp(scene, dt)
  movePulses(scene, dt, moving)
}
