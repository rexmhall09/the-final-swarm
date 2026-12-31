// Keeps the game smooth on a machine that cannot draw it at full sharpness: when frames come too slowly the picture is
// drawn with fewer pixels, a step at a time, and when there is time to spare it is sharpened again. Only the drawing
// is touched, never the run, which keeps its own clock (tick.ts). Pure, so it is tested without a screen.

/** The sharpness of each step, as a share of the full one across the picture. */
export const STEPS = [1, 0.85, 0.72, 0.6, 0.5]
// Frames slower than this on average are too slow; ones this quick leave room to try a sharper picture.
const SLOW = 1 / 46,
  QUICK = 1 / 57
// Frames looked at before each decision, and seconds left to settle after one.
const WINDOW = 80,
  HITCH = 8,
  SETTLE = 0.6
// How long it must run smoothly before a sharper step is tried, and how much longer after each try that failed.
const PATIENCE = 25

export class Pace {
  at = 0
  private frames: number[] = []
  private settle = SETTLE
  // The pace before the last step down, to tell whether fewer pixels helped at all.
  private before = 0
  private from = 0
  private smooth = 0
  private wait = PATIENCE
  private tried = false
  // Fewer pixels do not help just now: the screen is capped at 30, or the time goes elsewhere.
  private useless = false

  get scale() {
    return STEPS[this.at]
  }

  /** Takes the seconds the last frame lasted. Says whether the scale has changed. */
  frame(dt: number) {
    // A tab left and come back to is not a slow frame.
    if (!(dt > 0) || dt > 0.4) return false
    if (this.settle > 0) {
      this.settle -= dt
      return false
    }
    if (this.frames.push(dt) < WINDOW) return false
    // A hitch, as a new stretch of land is built, says nothing of how fast it draws: the slowest and quickest are left out.
    const kept = this.frames.sort((a, b) => a - b).slice(HITCH, WINDOW - HITCH),
      mean = kept.reduce((n, x) => n + x, 0) / kept.length
    this.frames = []
    if (this.before && mean > this.before * 0.94) {
      // No quicker for being blurrier. One step may only not have been enough, as a screen shows frames at its own beat;
      // after two, the picture goes back to where it was and stays there until frames come quicker again.
      if (this.at < this.from + 2 && this.at < STEPS.length - 1) return this.go(this.at + 1)
      this.useless = true
      this.before = 0
      return this.go(this.from)
    }
    this.before = 0
    if (this.useless && mean > SLOW) return false
    this.useless = false
    if (mean > SLOW) {
      this.smooth = 0
      // A sharper step that did not hold is not tried again for longer.
      if (this.tried) this.wait = Math.min(this.wait * 3, 600)
      this.tried = false
      if (this.at >= STEPS.length - 1) return false
      this.before = mean
      this.from = this.at
      return this.go(this.at + 1)
    }
    if (mean > QUICK || !this.at) return false
    this.smooth += mean * WINDOW
    if (this.smooth < this.wait) return false
    this.smooth = 0
    this.tried = true
    return this.go(this.at - 1)
  }

  private go(at: number) {
    this.at = at
    this.settle = SETTLE
    return true
  }
}
