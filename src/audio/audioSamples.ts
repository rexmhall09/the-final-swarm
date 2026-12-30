import { type Buf, floor, type Kit, random } from './audioForge'

// Recorded sounds, for what forging by arithmetic does worst: boots on grass and stone, a body landing, metal
// struck, and things blowing up. They are Kenney's Impact Sounds and Sci-Fi Sounds, given away under CC0 (public
// domain; the licences are in public/sfx), cut to mono MP3s. They load once the sound is first turned on; until
// they are in, every cue is forged as before, and a cue that has a recording is forged again from it once it is.

/** Each family of recordings, by the files in public/sfx (without the .mp3). */
export const FAMILIES = {
  grass: takes('footstep_grass', 5),
  stone: takes('footstep_concrete', 5),
  thump: takes('impactSoft_heavy', 5),
  deck: takes('impactPlate_heavy', 5),
  plate: takes('impactMetal_light', 5),
  clang: takes('impactMetal_heavy', 5),
  blast: takes('explosionCrunch', 5),
  boom: takes('lowFrequency_explosion', 2),
}
export type Family = keyof typeof FAMILIES

function takes(name: string, n: number) {
  return Array.from({ length: n }, (_, i) => `${name}_${String(i).padStart(3, '0')}`)
}

interface Take {
  data: Float32Array
  sr: number
}
const loaded = new Map<Family, Take[]>()
const turn = new Map<Family, number>()

/** Hand recordings in directly: a test, or the loader. */
export function setRecordings(family: Family, list: Take[]) {
  loaded.set(family, list)
}
/** Forget every recording: forging alone again. */
export function clearRecordings() {
  loaded.clear()
}
export function hasRecordings(family: Family) {
  return (loaded.get(family)?.length ?? 0) > 0
}

/**
 * One take of a family at the kit's rate, never the same take twice running, or undefined while it is not loaded.
 * Its first sound starts at once: the silence an MP3 begins with is cut off.
 */
export function recording(k: Kit, family: Family): Buf | undefined {
  const list = loaded.get(family)
  if (!list?.length) return
  let i = floor(random() * list.length)
  if (list.length > 1 && i === turn.get(family)) i = (i + 1) % list.length
  turn.set(family, i)
  const { data, sr } = list[i]
  let start = 0
  while (start < data.length && Math.abs(data[start]) < 0.003) start++
  const ratio = sr / k.sr,
    n = floor((data.length - start) / ratio),
    out = new Float32Array(n)
  for (let j = 0; j < n; j++) {
    const at = start + j * ratio,
      a = floor(at),
      f = at - a
    out[j] = (data[a] ?? 0) * (1 - f) + (data[a + 1] ?? 0) * f
  }
  return out
}

let loading: Promise<Family[]> | undefined
/** Fetch and decode every recording; resolves with the families that came in. Safe to call again. */
export function loadRecordings(ctx: BaseAudioContext, base: string) {
  loading ??= Promise.all(
    (Object.keys(FAMILIES) as Family[]).map(async (family) => {
      const list: Take[] = []
      for (const name of FAMILIES[family]) {
        try {
          const response = await fetch(`${base}sfx/${name}.mp3`)
          if (!response.ok) continue
          const audio = await ctx.decodeAudioData(await response.arrayBuffer())
          list.push({ data: audio.getChannelData(0).slice(), sr: audio.sampleRate })
        } catch {
          // A file that will not load is left out; the cue is forged instead.
        }
      }
      if (list.length) setRecordings(family, list)
      return list.length ? family : undefined
    }),
  ).then((got) => got.filter((f): f is Family => !!f))
  return loading
}
