// The scavenger's gun as it first sounded, before the sound was remade (1aa4eaf): a soft, falling triangle with
// a thin chirp over it, a small thump under it and a breath of hiss, the pitch sagging and a buzz coming in as
// it heats. It was liked, so it stayed. With it come the overheat and the cool-down it had then.
//
// It was played live in the browser, a few oscillators and filters at a time; here the same voices are forged
// into buffers, sample by sample, so that the mix can bank them like every other sound. Levels rise in straight
// lines and die away by ratio, pitches glide by ratio, and every oscillator starts at the start of its wave, as
// the browser's did.
import { type Buf, floor, type Kit, PI, sin, tanh, vary } from './audioForge'

type Pts = number[]
type Wave = 'sine' | 'tri' | 'saw' | 'square'

/** The browser's biquad resonance, given in decibels for a low or high pass, as the plain number the forge takes. */
const Q07 = 10 ** (0.7 / 20)
/** The old pink noise was scaled to its loudest sample; this is how much quieter than the forge's that made it. */
const PINK = 0.66

/** A level: straight lines between the points, and a last fall to nothing made by ratio, to a three-hundredth. */
function level(k: Kit, n: number, a: Pts): Buf {
  const out = new Float32Array(n),
    sr = k.sr,
    end = a.length - 2
  for (let i = floor(a[0] * sr); i < n; i++) {
    const t = i / sr
    if (t >= a[end]) break
    let j = 0
    while (j + 2 < end && t >= a[j + 2]) j += 2
    const t0 = a[j],
      t1 = a[j + 2],
      from = a[j + 1],
      to = a[j + 3],
      u = (t - t0) / (t1 - t0)
    out[i] = j + 2 === end && to === 0 && from > 0 ? from * 0.003 ** u : from + (to - from) * u
  }
  return out
}

/** An oscillator from `a[0]`, at the start of its wave, gliding by ratio between the points of `f`. */
function tone(k: Kit, n: number, wave: Wave, f: Pts | number, a: Pts): Buf {
  const start = floor(a[0] * k.sr),
    from = typeof f === 'number' ? f : f.map((v, i) => (i & 1 ? v : v - a[0])),
    hz = k.curve(n, from, true),
    env = level(k, n, a),
    out = new Float32Array(n)
  // The saw and the square have their corners rounded by the forge (its saw starts at the bottom, so half a
  // turn in); the triangle and the sine need none.
  const smooth =
    wave === 'saw' || wave === 'square'
      ? k.osc((n - start + 1) / k.sr, wave, from, wave === 'saw' ? 0.5 : 0)
      : undefined
  let p = 0
  for (let i = start; i < n; i++) {
    const x = smooth
      ? (smooth[i - start] ?? 0)
      : wave === 'sine'
        ? sin(2 * PI * p)
        : p < 0.25
          ? 4 * p
          : p < 0.75
            ? 2 - 4 * p
            : 4 * p - 4
    out[i] = x * env[i]
    p += hz[i - start] / k.sr
    p -= floor(p)
  }
  return out
}

/** Noise under a level. */
function hiss(k: Kit, n: number, colour: 'white' | 'pink', a: Pts): Buf {
  const x = k.noise(n / k.sr, colour),
    env = level(k, x.length, a),
    scale = colour === 'pink' ? PINK : 0.98
  for (let i = 0; i < x.length; i++) x[i] *= env[i] * scale
  return x
}

/** The browser's waveshaper with the old curve: soft clipping, the far ends held. */
function grit(x: Buf, amount: number) {
  const top = tanh(amount)
  for (let i = 0; i < x.length; i++) x[i] = tanh(Math.max(-1, Math.min(1, x[i])) * amount) / top
  return x
}

/**
 * One shot. `heat` is 0 to 1; `barrel` 0 or 1, the two barrels a little apart in pitch, fired in turn.
 * Heard more than anything else, so it is soft-edged, and a little different every shot.
 */
export function classicFire(k: Kit, heat: number, barrel: number): Buf {
  const p = vary(0.05) * (barrel ? 1 : 0.94) * (1 - 0.09 * heat),
    n = k.n(0.16),
    through = k.buf(0.16)
  k.add(through, tone(k, n, 'tri', [0, 760 * p, 0.035, 320 * p, 0.12, 210 * p], [0, 0, 0.002, 1, 0.13, 0]))
  k.add(through, tone(k, n, 'sine', [0, 1480 * p, 0.06, 500 * p], [0, 0, 0.002, 0.32 * (1 - 0.5 * heat), 0.08, 0]))
  k.add(through, k.lp(k.hp(hiss(k, n, 'white', [0, 0, 0.001, 0.12, 0.015, 0]), 2800, Q07), 4600 - 1500 * heat, Q07))
  if (heat > 0.55)
    k.add(through, tone(k, n, 'saw', [0, 210 * p, 0.1, 150], [0, 0, 0.004, 0.55 * (heat - 0.55), 0.11, 0]))
  const out = k.lp(through, 4600 - 1500 * heat, Q07)
  // The thump goes round the filter.
  return k.add(out, tone(k, n, 'sine', [0, 124, 0.06, 62], [0, 0, 0.003, 0.36, 0.075, 0]))
}

/** The gun overheats: power sagging away, steam venting, a rattle. */
export function classicHot(k: Kit): Buf {
  const n = k.n(0.64),
    out = k.buf(0.64)
  k.add(out, k.hp(hiss(k, n, 'white', [0, 0, 0.01, 0.6, 0.6, 0]), [0, 5200, 0.6, 2600], Q07))
  const body = tone(k, n, 'saw', [0, 330, 0.38, 96], [0, 0, 0.01, 0.5, 0.42, 0])
  k.add(body, tone(k, n, 'square', [0, 82, 0.3, 60], [0, 0, 0.01, 0.2, 0.3, 0]))
  k.add(out, k.lp(grit(body, 3), [0, 1400, 0.4, 300], Q07))
  for (let i = 0; i < 3; i++) {
    const at = 0.06 + i * 0.07
    k.add(out, k.bp(hiss(k, n, 'white', [at, 0, at + 0.001, 0.4, at + 0.02, 0]), 1800, 2))
  }
  return out
}

/** And works again: the action, the charge coming back, one quiet note. */
export function classicCool(k: Kit): Buf {
  const n = k.n(0.47),
    out = k.buf(0.47)
  k.add(out, k.bp(hiss(k, n, 'pink', [0, 0, 0.002, 0.6, 0.03, 0]), 1500, 2))
  k.add(out, k.bp(hiss(k, n, 'pink', [0.07, 0, 0.072, 0.8, 0.11, 0]), 900, 2))
  k.add(out, k.lp(tone(k, n, 'tri', [0.06, 196, 0.26, 523], [0.06, 0, 0.12, 0.4, 0.3, 0]), 2000, Q07))
  return k.add(out, tone(k, n, 'sine', 1318.5, [0.22, 0, 0.226, 0.35, 0.45, 0]))
}
