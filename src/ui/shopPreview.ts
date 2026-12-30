import * as T from 'three'
import { Batch } from '../render/paint'
import { frame, pose, reach, stage } from './shopScenes'

// The drones on the shop's cards, turning (shopScenes.ts), drawn by one small WebGL renderer that every
// card shares: each card is drawn in turn and copied onto that card's own flat canvas. The renderer is made the first
// time the shop opens and kept for the page, so opening the shop again compiles nothing and no GL context is ever
// left behind; while the shop is shut nothing is drawn and its drawing buffer is shrunk to a pixel. A card that is
// gone, or every card when motion is reduced, is drawn once and held still.

/** What a card shows: the drone of `type` on the canvas it owns. */
export interface Card {
  canvas: Surface
  type: number
}
export type Look = 'ready' | 'taken' | 'gone'
/** The bit of a canvas element this uses, so the loop can be tested without a page. */
export interface Surface {
  width: number
  height: number
  readonly clientWidth: number
  readonly clientHeight: number
  dataset: Record<string, string | undefined>
  getContext(kind: '2d'): Pick<CanvasRenderingContext2D, 'clearRect' | 'drawImage'> | null
}
/** Draws one card's picture, `w` by `h` pixels, and hands back what to copy it from (its top-left corner). */
export interface Lens {
  paint(type: number, t: number, still: boolean, w: number, h: number, level?: number): CanvasImageSource | null
  /** Lets go of the drawing buffer while nothing is shown. */
  rest(): void
  dispose(): void
  readonly lost: boolean
  /** Called when the context is lost or comes back. */
  wake?: () => void
}
export interface Clock {
  now(): number
  frame(f: (now: number) => void): number
  cancel(id: number): void
  /** Whether the player asked for less motion. */
  still(): boolean
  /** Pixels per CSS pixel, for a sharp picture. */
  density(): number
}

/** Frames a second the cards are drawn at: their motion is slow, and the game waits underneath. */
export const FPS = 30
/** The most pixels one card is drawn with. */
export const BUDGET = 360_000
// Each card's loop starts this much later than the one before, so the three never act at once.
const STAGGER = 1.37

interface Slot extends Card {
  look: Look
  drawn: boolean
  w: number
  h: number
}

export class Showcase {
  private slots: Slot[] = []
  private lens?: Lens | null
  private id = 0
  private last = -Infinity
  private start = 0
  constructor(
    private make: () => Lens | null = shared,
    private clock: Clock = browser,
  ) {}

  /** Whether cards are being drawn (false where WebGL is missing or was lost: the cards show their marks). */
  get live() {
    return !!this.lens && !this.lens.lost
  }
  /** Whether the loop is waiting on a frame. */
  get running() {
    return this.id !== 0
  }

  /** Shows these cards, from the start of their loops. */
  show(cards: Card[]) {
    this.stop()
    if (this.lens === undefined) {
      this.lens = this.make()
      if (this.lens) this.lens.wake = () => this.refresh()
    }
    this.slots = cards.map((c) => ({ ...c, look: 'ready', drawn: false, w: 0, h: 0 }))
    this.start = this.clock.now()
    this.last = -Infinity
    this.kick()
  }
  /** A card was taken, or let go: a card that is gone is held still. */
  look(i: number, look: Look) {
    const s = this.slots[i]
    if (!s || s.look === look) return
    s.look = look
    s.drawn = false
    this.kick()
  }
  /** Something changed that may need drawing again: the screen's size, or the wish for less motion. */
  refresh() {
    for (const s of this.slots) {
      s.drawn = false
      if (!this.live) delete s.canvas.dataset.live
    }
    this.kick()
  }
  /** Stops drawing and forgets the cards. */
  hide() {
    this.stop()
    for (const s of this.slots) delete s.canvas.dataset.live
    this.slots = []
    this.lens?.rest()
  }
  /** Lets go of the renderer and its context for good. */
  dispose() {
    this.hide()
    this.lens?.dispose()
    this.lens = undefined
  }

  private stop() {
    if (this.id) this.clock.cancel(this.id)
    this.id = 0
  }
  private kick() {
    if (!this.id && this.slots.length && this.live) this.id = this.clock.frame(this.tick)
  }
  private tick = (now: number) => {
    this.id = 0
    if (!this.slots.length || !this.lens) return
    if (now - this.last < 1000 / FPS - 4) {
      this.id = this.clock.frame(this.tick)
      return
    }
    this.last = now
    const still = this.clock.still()
    let moving = false
    for (const [i, s] of this.slots.entries()) {
      const hold = still || s.look === 'gone'
      if (!this.draw(s, (now - this.start) / 1000 + i * STAGGER, hold)) continue
      if (!hold) moving = true
    }
    // Nothing left moving: no more frames until something changes.
    if (moving) this.id = this.clock.frame(this.tick)
  }
  // Draws one card if it needs it; false when it cannot be drawn now.
  private draw(s: Slot, t: number, hold: boolean) {
    const lens = this.lens!
    if (lens.lost) {
      delete s.canvas.dataset.live
      return false
    }
    const c = s.canvas,
      cw = c.clientWidth,
      ch = c.clientHeight
    if (cw < 2 || ch < 2) return false
    let k = Math.min(2, Math.max(1, this.clock.density()))
    if (cw * ch * k * k > BUDGET) k = Math.sqrt(BUDGET / (cw * ch))
    const w = Math.round(cw * k),
      h = Math.round(ch * k)
    if (hold && s.drawn && s.w === w && s.h === h) return true
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
    }
    const ctx = c.getContext('2d')
    const from = ctx && lens.paint(s.type, t, hold, w, h)
    if (!ctx || !from) return false
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(from, 0, 0, w, h, 0, 0, w, h)
    s.drawn = true
    s.w = w
    s.h = h
    c.dataset.live = ''
    return true
  }
}

const browser: Clock = {
  now: () => performance.now(),
  frame: (f) => requestAnimationFrame(f),
  cancel: (id) => cancelAnimationFrame(id),
  still: () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  density: () => devicePixelRatio || 1,
}

// The light on the cards: a warm key from high on the left, a cool sky, a dark ground, and a thin rim from behind,
// over the same parts and colours the game draws (paint.ts), boxes with their worn bevel. Lit parts glow as in play.
const vertex = /* glsl */ `
attribute float shape;
attribute vec4 dye;
varying vec3 vN;
varying vec3 vC;
varying vec3 vV;
varying vec3 vL;
varying vec3 vS;
varying vec3 vNl;
varying vec3 vAx;
varying vec3 vAy;
varying vec3 vAz;
varying float vShape;
void main(){
  mat3 m=mat3(instanceMatrix);
  vS=vec3(length(m[0]),length(m[1]),length(m[2]));
  vAx=m[0]/max(vS.x,.000001);
  vAy=m[1]/max(vS.y,.000001);
  vAz=m[2]/max(vS.z,.000001);
  vShape=shape;
  vL=position;
  vNl=normal;
  vec3 n=m*(normal/max(vec3(.0000001),vS*vS));
  vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
  vN=normalize(mat3(modelMatrix)*n);
  vC=instanceColor;
  // Panel lines, dark intakes and bare metal, painted into the drones' own forms.
  if(shape>7.5){
    vC=mix(vC,dye.rgb,dye.a);
    vShape=1.;
  }
  vV=cameraPosition-p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`
const solidFragment = /* glsl */ `
uniform vec3 keyDir;
uniform vec3 key;
uniform vec3 sky;
uniform vec3 ground;
uniform vec3 rim;
varying vec3 vN;
varying vec3 vC;
varying vec3 vV;
varying vec3 vL;
varying vec3 vS;
varying vec3 vNl;
varying vec3 vAx;
varying vec3 vAy;
varying vec3 vAz;
varying float vShape;
void main(){
  vec3 c=vC;
  if(c.r>1.5){
    c.r-=2.;
    gl_FragColor=vec4(min(c*1.06,vec3(1.)),1.);
    return;
  }
  vec3 n=normalize(vN);
  float worn=0.;
  if(vShape<.5){
    vec3 d=(.5-abs(vL))*vS;
    float r=clamp(.22*min(vS.x,min(vS.y,vS.z)),.012,.085);
    vec3 w=(1.-smoothstep(vec3(0.),vec3(r),d))*(1.-abs(vNl));
    vec3 side=sign(vL);
    n=normalize(n+.95*(vAx*w.x*side.x+vAy*w.y*side.y+vAz*w.z*side.z));
    worn=max(w.x,max(w.y,w.z));
  }
  vec3 v=normalize(vV);
  float lit=max(dot(n,keyDir),0.);
  vec3 col=c*(mix(ground,sky,.5+.5*n.y)+key*lit);
  col+=key*pow(max(dot(n,normalize(keyDir+v)),0.),28.)*.16;
  col+=rim*pow(1.-max(dot(n,v),0.),3.)*(.4+.6*max(n.y,0.));
  col+=worn*.04;
  gl_FragColor=vec4(col,1.);
}`
// Light drawn over the picture: a colour at the strength it is given, laid over what is behind it.
const fxFragment = /* glsl */ `
varying vec3 vC;
void main(){
  vec3 c=vC;
  if(c.r>1.5)c.r-=2.;
  float a=max(c.r,max(c.g,c.b));
  gl_FragColor=vec4(c,a);
}`

const rgb = (hex: number) => new T.Color(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255)
// Where the lens looks from: in front, a little to the right and above.
const VIEW = new T.Vector3(0.38, 0.5, 1).normalize()
const FOV = 30

// The shop's cards and the portraits are drawn by the same renderer.
let one: Lens | null | undefined
const shared = () => (one === undefined ? (one = studio()) : one)

const portraits = new Map<string, string>()
/** A drone's picture at a level, as an image's address, drawn once and kept; or nothing where it cannot be drawn. */
export function portrait(type: number, level = 1): string {
  const key = type + '.' + level
  let url = portraits.get(key)
  if (url) return url
  const lens = shared()
  if (!lens || lens.lost) return ''
  const c = document.createElement('canvas')
  c.width = 132
  c.height = 108
  const ctx = c.getContext('2d'),
    from = ctx && lens.paint(type, 0, true, c.width, c.height, level)
  if (!ctx || !from) return ''
  ctx.drawImage(from, 0, 0, c.width, c.height, 0, 0, c.width, c.height)
  url = c.toDataURL()
  portraits.set(key, url)
  return url
}

/** The one renderer the cards share, or nothing where WebGL cannot be had. */
export function studio(): Lens | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  let renderer: T.WebGLRenderer
  try {
    renderer = new T.WebGLRenderer({
      canvas,
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    })
  } catch {
    return null
  }
  let lost = false
  const lens: Lens = {
    get lost() {
      return lost
    },
    paint,
    rest,
    dispose,
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    if (lost) return
    lost = true
    lens.wake?.()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    lens.wake?.()
  })
  renderer.setPixelRatio(1)
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = T.LinearSRGBColorSpace
  const scene = new T.Scene()
  const solid = new T.ShaderMaterial({
    uniforms: {
      keyDir: { value: new T.Vector3(-0.55, 0.75, 0.45).normalize() },
      key: { value: rgb(0xd8ccb4) },
      sky: { value: rgb(0x8a95a0) },
      ground: { value: rgb(0x34322f) },
      rim: { value: rgb(0x5f8f8a) },
    },
    vertexShader: vertex,
    fragmentShader: solidFragment,
  })
  const glow = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fxFragment,
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
  })
  const parts = new Batch(scene, solid, 64),
    light = new Batch(scene, glow, 64)
  const camera = new T.PerspectiveCamera(FOV, 1, 0.05, 60)
  let W = 1,
    H = 1
  renderer.setSize(W, H, false)
  return lens
  function paint(type: number, t: number, still: boolean, w: number, h: number, level?: number) {
      if (lost) return null
      // The buffer only grows while the shop is open, so it is not made again for every card.
      if (w > W || h > H) renderer.setSize((W = Math.max(W, w)), (H = Math.max(H, h)), false)
      parts.clear()
      light.clear()
      stage(parts.draw, light.draw, type, t, still, level)
      parts.flush()
      light.flush()
      // A portrait is framed close on the drone as it is held; a turning card leaves room for its whole turn.
      const f = frame(level === undefined ? reach(type) : pose(type, level), w / h, FOV, VIEW, level === undefined ? 1.06 : 1.03)
      camera.aspect = w / h
      camera.near = Math.max(0.05, f.distance * 0.2)
      camera.far = f.distance * 4
      camera.position.copy(f.eye)
      camera.lookAt(f.target)
      camera.updateProjectionMatrix()
      // The picture sits in the buffer's top-left corner; GL counts from the bottom.
      renderer.setViewport(0, H - h, w, h)
      renderer.render(scene, camera)
      return canvas
  }
  function rest() {
      parts.clear()
      light.clear()
      parts.flush()
      light.flush()
      if (W > 1 || H > 1) renderer.setSize((W = 1), (H = 1), false)
  }
  function dispose() {
      // The parts' shapes are the game's own (paint.ts), shared with its renderer: only this renderer's copies go.
      for (const b of [parts, light]) for (const m of b.meshes.values()) m.dispose()
      solid.dispose()
      glow.dispose()
      renderer.dispose()
      lens.wake = undefined
      lost = true
      renderer.forceContextLoss()
  }
}
