// Where the thumbs go. One pure function from the screen and its safe areas to every touch target,
// so the layout can be checked for a dozen phones without drawing any of them. The interface applies
// the boxes to the pads; controls.ts only needs to know the roles.
//
// Left thumb: a floating stick, planted wherever it lands inside `zone`. Right thumb: Fire at the
// corner where it rests, with Jump above it, Dash beside it and Use between them on a short arc, and the heavy
// shot, which is pressed seldom, above Jump.
// Everything else on the glass turns the camera.

export interface Box {
  x: number
  y: number
  w: number
  h: number
}
export interface Insets {
  t: number
  r: number
  b: number
  l: number
}
export interface Layout {
  portrait: boolean
  fire: Box
  jump: Box
  dash: Box
  heavy: Box
  use: Box
  halt: Box
  // Opens the drones' own screen, beside the pause button.
  drones: Box
  // The drones' orders, beside that.
  order: Box
  // Where the stick sits at rest, and the part of the glass where a new touch plants it.
  stick: Box
  zone: Box
  // Where the notes and prompts sit: their distance from the bottom edge and the width they may take.
  calls: { bottom: number; width: number }
  hud: Hud
}
// The bars and counters along the top edge: health with the counters under it, the tape, a guardian's bar.
export interface Hud {
  // Estimated size of what the rows hold, for checking that nothing overlaps.
  vital: Box
  store: Box
  way: Box
  guard: Box
}
/** What the counters can grow to: scrap in the thousands and cells. */
export const storeWidth = 112
export const wayWidth = 112

/** Space left between neighbouring targets, in CSS pixels. */
export const gap = 12
/** The smallest a target may be: the platform guidelines say 44, and a thumb rolls. */
export const least = 48
/** Margins kept from the edge whatever the safe area says. */
export const margin: Insets = { t: 12, r: 14, b: 12, l: 14 }

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
const box = (cx: number, cy: number, size: number): Box => ({
  x: cx - size / 2,
  y: cy - size / 2,
  w: size,
  h: size,
})
export const right = (b: Box) => b.x + b.w
export const bottom = (b: Box) => b.y + b.h
export function apart(a: Box, b: Box) {
  // The empty space between two boxes, negative if they overlap.
  const dx = Math.max(a.x - right(b), b.x - right(a)),
    dy = Math.max(a.y - bottom(b), b.y - bottom(a))
  return Math.max(dx, dy)
}

/** `lefty` puts the stick under the right thumb and the pads under the left. The top edge stays as it is. */
export function layout(w: number, h: number, raw: Insets, lefty = false): Layout {
  if (lefty) {
    const top = layout(w, h, raw),
      L = layout(w, h, { ...raw, l: raw.r, r: raw.l }),
      over = (b: Box): Box => ({ ...b, x: w - right(b) })
    // Under the stacked counters on the smallest phones, the heavy shot sits a hair lower.
    if (apart(over(L.heavy), top.hud.store) < 4) L.heavy.y += 4
    return {
      ...top,
      fire: over(L.fire),
      jump: over(L.jump),
      dash: over(L.dash),
      heavy: over(L.heavy),
      use: over(L.use),
      stick: over(L.stick),
      zone: over(L.zone),
      calls: L.calls,
    }
  }
  const ins: Insets = {
    t: Math.max(margin.t, raw.t),
    r: Math.max(margin.r, raw.r),
    b: Math.max(margin.b, raw.b),
    l: Math.max(margin.l, raw.l),
  }
  const portrait = h > w
  const short = Math.min(w, h)
  const u = clamp(short * 0.185, 52, 74)
  const sizes = {
    fire: Math.round(u * 1.3),
    jump: Math.round(u),
    dash: Math.round(u * 0.92),
    use: Math.round(u * 0.92),
    heavy: Math.max(least, Math.round(u * 0.82)),
  }

  // Fire sits where the right thumb rests: a little in from the corner, higher in portrait where
  // the thumb comes up from the bottom edge.
  const rf = sizes.fire / 2
  const cx = w - ins.r - 6 - rf
  const cy = h - ins.b - (portrait ? 44 : 22) - rf
  const fire = box(cx, cy, sizes.fire)
  // An angle of 0 is straight left of Fire, 90 straight up.
  const around = (name: 'jump' | 'dash' | 'use', degrees: number, push = 0) => {
    const r = sizes[name] / 2,
      d = rf + r + gap + push,
      a = (degrees * Math.PI) / 180
    return box(cx - d * Math.cos(a), cy - d * Math.sin(a), sizes[name])
  }
  const jump = around('jump', 84)
  const dash = around('dash', 6)
  // Use rides the diagonal, as near as it can be without touching either neighbour.
  let use = around('use', 45)
  for (let push = 0; push < 80 && (apart(use, jump) < gap || apart(use, dash) < gap); push += 2)
    use = around('use', 45, push)

  const heavy: Box = {
    x: jump.x + (jump.w - sizes.heavy) / 2,
    y: jump.y - gap - sizes.heavy,
    w: sizes.heavy,
    h: sizes.heavy,
  }

  const cluster = [fire, jump, dash, use, heavy]
  const left = Math.min(...cluster.map((b) => b.x)),
    top = Math.min(...cluster.map((b) => b.y))

  const rest = clamp(short * 0.3, 100, 124)
  const stick = box(ins.l + 20 + rest / 2, h - ins.b - (portrait ? 48 : 26) - rest / 2, rest)
  const zoneTop = portrait ? h / 2 + 72 : h * 0.26
  const zone: Box = {
    x: 0,
    y: zoneTop,
    w: Math.min(portrait ? w * 0.46 : w * 0.38, left - gap),
    h: h - zoneTop,
  }
  const halt: Box = { x: w - ins.r - 44, y: ins.t, w: 44, h: 44 }
  const drones: Box = { x: halt.x - 52, y: halt.y, w: 44, h: 44 }
  const order: Box = { x: drones.x - 52, y: halt.y, w: 44, h: 44 }

  // The top edge. Health sits at the left and the pause button at the right, whatever the screen.
  // The counters lie under it. In portrait the tape has no room between them, so it lies one row down.
  const vital: Box = { x: ins.l, y: ins.t, w: Math.min(126, w * 0.34), h: 40 }
  const store: Box = { x: ins.l, y: ins.t + 46, w: storeWidth, h: 18 }
  // On the narrowest it goes under the counters as well.
  const wayY = ins.t + (!portrait ? 0 : (w - wayWidth) / 2 < right(store) ? 68 : 52)
  const way: Box = { x: (w - wayWidth) / 2, y: wayY, w: wayWidth, h: 15 }
  // A guardian's bar sits under the tape, narrowed to keep between the counters and the buttons.
  const gw = portrait ? Math.min(400, w * 0.72) : Math.min(400, w * 0.44, 2 * (w / 2 - right(store) - 8), 2 * (order.x - w / 2 - 8))
  const guard: Box = { x: (w - gw) / 2, y: wayY + 24, w: gw, h: 36 }
  const hud: Hud = { vital, store, way, guard }

  const calls = portrait
    ? { bottom: h - top + 10, width: w - ins.l - ins.r }
    : {
        bottom: ins.b + 8,
        width: Math.max(
          150,
          2 * Math.min(left - gap - w / 2, w / 2 - (right(stick) + gap)),
        ),
      }
  return { portrait, fire, jump, dash, heavy, use, halt, drones, order, stick, zone, calls, hud }
}
