import { clamp, max, PI, smooth } from '../game/math'

// The scavenger stands to the left of the crosshair because the camera rides over the right shoulder.
// The shoulder is a distance in metres, so on a tall phone screen, where the picture is narrow, the same
// distance would push the scavenger off the edge. This keeps the whole body, and the gun it carries
// on its right, inside the picture at the usual zoom and still clear of the crosshair.

// The view's vertical angle (view.ts): a tall picture is given a wider lens.
export const lens = (aspect: number) => 74.5 - 12.8 * smooth(0.48, 1.08, aspect)
const BODY = 0.7 // from the scavenger's middle to the far edge of the gun, metres
const ROOM = 0.8 // the share of the half-width the body may use: sprint and dash widen the lens, not the margin
const LEAST = 0.6 // never closer to the middle than this, or the body sits on the crosshair
const MOST = 1.44 // the original shoulder, kept wherever the picture is wide enough
const SLIDE = 3.4 // closer than this the game slides the camera in from the shoulder (session.ts), by reach / SLIDE
const LEFT = 0.43 // from the scavenger's middle to the far edge of the left arm and scarf, metres
const EDGE = 0.97 // the share of the half-width the left arm may reach when the camera is at its nearest

export function shoulder(aspect: number, reach: number) {
  // Camera-to-body distance. Under 3.4 the game already slides the camera inwards by reach / 3.4, and
  // the picture narrows with it, so the same share holds.
  const half = (d: number) => d * Math.tan((lens(aspect) * PI) / 360) * aspect
  const wide = clamp(ROOM * half(max(reach, SLIDE)) - BODY, LEAST, MOST)
  if (reach < 1 || reach >= SLIDE) return wide
  // But the body does not shrink with the picture. Right behind the scavenger on a narrow screen the arm
  // would leave the left edge, so the shoulder gives way, only as far as that needs: the camera sits on
  // the scavenger's line, the arm stays in and the crosshair is still the middle of the picture.
  const slide = reach / SLIDE
  return clamp((EDGE * half(reach) - LEFT) / slide, 0, wide)
}
