// app/cyberscape/render.ts
//
// Draws a scene. A solid has a colour of its own, and each of its corners is
// also lit by the lights, pulses and pointer near it, in their colours.

import { drawLight, mix, rgba, type Tone, toneAt } from './palette'
import { colorOf, type Light, linkSlack, PULSE_TAIL, type Scene, type Solid } from './scene'

/** Something bright enough to light a solid. */
interface Lamp {
  x: number
  y: number
  reach: number
  power: number
  tone: Tone
}

const POINTER_REACH = 190
const POINTER_TONE: Tone = { b: 250, g: 225, r: 110 }
const WHITE: Tone = { b: 255, g: 255, r: 255 }

const nearPointer = (scene: Scene, x: number, y: number) => {
  if (!scene.pointer.over) return 0
  const distance = Math.hypot(scene.pointer.x - x, scene.pointer.y - y)
  return distance < POINTER_REACH ? (1 - distance / POINTER_REACH) ** 2 : 0
}

/** Faint, still points far behind everything. Their positions follow from the clock alone. */
function drawDust(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const { width, height } = scene
  const count = Math.round((width * height) / 1500)
  ctx.globalAlpha = 0.3 * Math.min(1, scene.clock)
  ctx.fillStyle = '#c9b8ff'
  ctx.beginPath()
  for (let i = 0; i < count; i++) {
    // Steps of an irrational number spread the points evenly without a pattern
    const spreadX = (i * 0.754877666) % 1
    const spreadY = (i * 0.569840291) % 1
    const depth = (i % 7) / 7
    const x =
      (((spreadX * width + scene.clock * (1 + depth * 2.5) + scene.cameraX * depth * 0.4) % width) + width) % width
    const y = spreadY * height
    const size = 0.6 + depth * 0.5
    ctx.rect(x, y, size, size)
  }
  ctx.fill()
}

function drawLinks(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const { width, height } = scene
  for (const link of scene.links.values()) {
    const { a, b, strength } = link
    if (Math.max(a.sx, b.sx) < 0 || Math.min(a.sx, b.sx) > width) continue
    if (Math.max(a.sy, b.sy) < 0 || Math.min(a.sy, b.sy) > height) continue
    const lit = Math.max(a.heat, b.heat) * 0.2 + nearPointer(scene, (a.sx + b.sx) / 2, (a.sy + b.sy) / 2) * 0.6
    const depth = 0.55 + ((a.depth + b.depth) / 2) * 0.45
    const shown = strength * linkSlack(link) * Math.min(a.life, b.life) * depth
    const alpha = shown * Math.min(1, 0.16 + lit)
    if (alpha < 0.01) continue
    const gradient = ctx.createLinearGradient(a.sx, a.sy, b.sx, b.sy)
    gradient.addColorStop(0, rgba(toneAt(colorOf(scene, a.hue)), alpha))
    gradient.addColorStop(1, rgba(toneAt(colorOf(scene, b.hue)), alpha))
    ctx.strokeStyle = gradient
    ctx.lineWidth = 0.7 + depth * 0.4
    ctx.beginPath()
    ctx.moveTo(a.sx, a.sy)
    ctx.lineTo(b.sx, b.sy)
    ctx.stroke()
    // The trail a pulse leaves is what shows the web is there
    if (link.heat < 0.03) continue
    ctx.strokeStyle = rgba(toneAt(colorOf(scene, link.color)), shown * link.heat * 0.8)
    ctx.stroke()
  }
}

function drawPulses(ctx: CanvasRenderingContext2D, scene: Scene, lamps: Lamp[]): void {
  for (const { from, to, travelled, color: hue } of scene.pulses) {
    const dx = to.sx - from.sx
    const dy = to.sy - from.sy
    const length = Math.hypot(dx, dy) || 1
    const at = Math.min(1, travelled / length)
    const tail = Math.max(0, at - PULSE_TAIL / length)
    const x = from.sx + dx * at
    const y = from.sy + dy * at
    const color = colorOf(scene, hue)
    const tone = toneAt(color)
    const gradient = ctx.createLinearGradient(from.sx + dx * tail, from.sy + dy * tail, x, y)
    gradient.addColorStop(0, rgba(tone, 0))
    gradient.addColorStop(1, rgba(mix(tone, WHITE, 0.6), 1))
    ctx.strokeStyle = gradient
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(from.sx + dx * tail, from.sy + dy * tail)
    ctx.lineTo(x, y)
    ctx.stroke()
    drawLight(ctx, color, x, y, 13)
    lamps.push({ power: 2, reach: 130, tone, x, y })
  }
}

function drawFreeLight(ctx: CanvasRenderingContext2D, scene: Scene, light: Light, lamps: Lamp[]): void {
  const color = colorOf(scene, light.hue)
  const lit = Math.min(1, light.heat + nearPointer(scene, light.sx, light.sy) * 0.6)
  // Arriving lights grow as well as fade, since a faint white core looks grey
  const radius = (5 + light.depth ** 2 * 17) * (1 + lit * 0.55) * (0.35 + light.life * 0.65)
  const inView =
    light.sx > -radius && light.sx < scene.width + radius && light.sy > -radius && light.sy < scene.height + radius
  if (inView) {
    ctx.globalAlpha = light.life * Math.min(1, 0.5 + light.depth * 0.4 + lit * 0.4)
    drawLight(ctx, color, light.sx, light.sy, radius)
  }
  lamps.push({ power: light.life * (0.55 + lit * 0.9), reach: 110, tone: toneAt(color), x: light.sx, y: light.sy })
}

const projected = Array.from({ length: 24 }, () => ({ alpha: 0, b: 0, g: 0, r: 0, x: 0, y: 0 }))

function drawSolid(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  light: Light,
  solid: Solid,
  lamps: readonly Lamp[],
): void {
  const { frame, radius } = solid
  const [cosX, sinX, cosY, sinY] = [
    Math.cos(solid.turnX),
    Math.sin(solid.turnX),
    Math.cos(solid.turnY),
    Math.sin(solid.turnY),
  ]
  const color = colorOf(scene, light.hue)
  const own = toneAt(color)
  const hot = mix(own, WHITE, 0.45)
  const presence = light.life * (0.62 + light.depth * 0.38)

  for (let i = 0; i < frame.vertexCount; i++) {
    const [px, py, pz] = [frame.positions[i * 3], frame.positions[i * 3 + 1], frame.positions[i * 3 + 2]]
    const x = px * cosY + pz * sinY
    const z1 = pz * cosY - px * sinY
    const y = py * cosX - z1 * sinX
    const z = py * sinX + z1 * cosX
    const point = projected[i]
    const near = 1 / (1 - z * 0.18)
    point.x = light.sx + x * radius * near
    point.y = light.sy + y * radius * near
    // The far side of the wireframe falls away, which is what makes it read as solid
    point.alpha = presence * (0.25 + 0.75 * ((z + 1) / 2) ** 1.4)

    let r = own.r * 0.62 + hot.r * light.heat * 0.75
    let g = own.g * 0.62 + hot.g * light.heat * 0.75
    let b = own.b * 0.62 + hot.b * light.heat * 0.75
    for (const lamp of lamps) {
      const dx = lamp.x - point.x
      const dy = lamp.y - point.y
      if (Math.abs(dx) > lamp.reach || Math.abs(dy) > lamp.reach) continue
      const distance = Math.hypot(dx, dy)
      if (distance > lamp.reach) continue
      // Corners that face the lamp catch more of it
      const facing = distance === 0 ? 1 : Math.max(0, (dx * x + dy * y) / distance)
      const amount = lamp.power * (1 - distance / lamp.reach) ** 2 * (0.4 + facing * 0.9)
      r += lamp.tone.r * amount
      g += lamp.tone.g * amount
      b += lamp.tone.b * amount
    }
    // Past full brightness, keep the hue and only lean toward white
    const peak = Math.max(r, g, b, 255)
    const bleach = Math.min(0.4, (peak - 255) / 700)
    const expose = (channel: number) => Math.round((channel / peak) * 255 * (1 - bleach) + 255 * bleach)
    point.r = expose(r)
    point.g = expose(g)
    point.b = expose(b)
  }

  // A wide faint pass under the crisp one is the glow
  const glow = presence * (0.1 + light.heat * 0.22)
  ctx.strokeStyle = rgba(own, 1)
  ctx.lineWidth = 5
  const whole = new Path2D()
  for (let i = 0; i < frame.edges.length; i++) {
    const weight = frame.edgeWeights[i]
    if (weight < 0.02) continue
    const [a, b] = [projected[frame.edges[i][0]], projected[frame.edges[i][1]]]
    const fading = weight < 0.98
    const path = fading ? new Path2D() : whole
    path.moveTo(a.x, a.y)
    path.lineTo(b.x, b.y)
    if (!fading) continue
    ctx.globalAlpha = glow * weight
    ctx.stroke(path)
  }
  ctx.globalAlpha = glow
  ctx.stroke(whole)

  ctx.lineWidth = 0.9 + light.depth * 0.8
  for (let i = 0; i < frame.edges.length; i++) {
    const weight = frame.edgeWeights[i]
    if (weight < 0.02) continue
    const [a, b] = [projected[frame.edges[i][0]], projected[frame.edges[i][1]]]
    const gradient = ctx.createLinearGradient(a.x, a.y, b.x, b.y)
    gradient.addColorStop(0, rgba(a, a.alpha))
    gradient.addColorStop(1, rgba(b, b.alpha))
    ctx.globalAlpha = weight
    ctx.strokeStyle = gradient
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
  }

  // The lamp inside
  ctx.globalAlpha = light.life * (0.55 + light.heat * 0.45)
  drawLight(ctx, color, light.sx, light.sy, radius * 0.42 * (1 + light.heat * 0.9))
}

function drawWaves(ctx: CanvasRenderingContext2D, scene: Scene): void {
  for (const wave of scene.waves) {
    const color = colorOf(scene, wave.color)
    const tone = toneAt(color)
    const fade = (1 - wave.age) ** 1.6
    ctx.strokeStyle = rgba(mix(tone, WHITE, 0.35), 1)
    for (const [behind, alpha, thickness] of [
      [0, 0.85, 1.6],
      [22, 0.35, 1],
    ]) {
      const radius = wave.radius - behind
      if (radius <= 0) continue
      ctx.globalAlpha = fade * alpha
      ctx.lineWidth = thickness
      ctx.beginPath()
      ctx.arc(wave.x, wave.y, radius, 0, Math.PI * 2)
      ctx.stroke()
    }
    // The flash closes up rather than fading: a white core at low alpha turns grey
    const flash = Math.max(0, 1 - wave.age * 3.5)
    ctx.globalAlpha = 1
    if (flash > 0) drawLight(ctx, color, wave.x, wave.y, 46 * flash)
  }
}

/** Draws one frame. `quiet` fades whatever sits behind the logo and the nav. */
export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene, quiet: HTMLCanvasElement | null): void {
  const lamps: Lamp[] = []
  ctx.clearRect(0, 0, scene.width, scene.height)
  ctx.lineCap = 'round'

  drawDust(ctx, scene)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'lighter'
  drawLinks(ctx, scene)
  drawPulses(ctx, scene, lamps)
  for (const light of scene.lights) if (!light.solid) drawFreeLight(ctx, scene, light, lamps)
  if (scene.pointer.over) {
    lamps.push({ power: 1, reach: POINTER_REACH, tone: POINTER_TONE, x: scene.pointer.x, y: scene.pointer.y })
  }
  const farFirst = scene.lights.filter((light) => light.solid).sort((a, b) => a.depth - b.depth)
  for (const light of farFirst) if (light.solid) drawSolid(ctx, scene, light, light.solid, lamps)
  drawWaves(ctx, scene)

  if (quiet) {
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'destination-out'
    ctx.drawImage(quiet, 0, 0, scene.width, scene.height)
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}
