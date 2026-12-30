import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { skylight } from './cave'
import { island } from './island'
import type { Landscape } from '../ui/map'
import { V } from '../game/math'
import { moor } from '../game/surface'
import { type Underfoot, grit, puddled, underfoot } from './underfoot'
import { Run } from '../game/session'
import { village } from './village'
import { weather } from './weather'

const lands = [village(), moor(), island()]
const at = (m: Landscape, p: V, rain: number) =>
  underfoot(m, p, rain, undefined, { made: 'earth', wet: 0, water: 'none', y: 0 } as Underfoot)

test('the puddles underfoot are the puddles that are drawn', () => {
  // The same sum is kept in two places. If one of these lines changes in the shader, change puddled() with it.
  const shader = readFileSync(new URL('../render/light.ts', import.meta.url), 'utf8')
  for (const line of [
    'stroke=grain(vec3(w.x*.42+w.y*.19,w.y*1.25-w.x*.27,3.1));',
    'fine=grain(vec3(w*2.6,5.3));',
    'float t=smoothstep(.47,.53,vShape+(stroke-.5)*.44+(fine-.5)*.26+(blade-.25)*.16);',
    'float grit=grain(vec3(w*15.,2.2)),scuff=grain(vec3(w.x*1.7+w.y*.9,w.y*1.4-w.x*.8,8.4));',
    't*=1.-smoothstep(.62,.7,scuff+(fine-.5)*.3)*(1.-smoothstep(.75,1.,vShape))*.8;',
    'float dip=vnoise(w*.66+6.1)+.33*(stroke-.5)+.2*(scuff-.5)+.18*(fine-.5);',
    'float level=dip+.29*rain+.075*(grit-.5);',
    'float shallow=smoothstep(.975,.997,n.y);',
    'float water=smoothstep(.817,.851,level)*shallow;',
    'float shape=wet+.5*(grain(vec3(at*.21,9.1))-.5)+.22*(grain(vec3(at*.83,2.3))-.5);',
    'float puddle=smoothstep(.56,.6,shape);',
  ])
    expect(shader).toContain(line)
})

test('rain stands on the trail in patches, more of them the harder it falls, and nowhere in the dry', () => {
  const m = lands[1]
  let light = 0,
    hard = 0,
    all = 0
  for (let a = 5; a < 600; a += 2) {
    const p = m.along(a)
    all++
    expect(puddled(m, p.x, p.z, 0)).toBe(false)
    light += Number(puddled(m, p.x, p.z, 0.4))
    hard += Number(puddled(m, p.x, p.z, 1))
    // turf well off the trail holds none
    const off = m.at(p.x + 60, -p.z)
    if (m.worn(off.x, off.z) > 6) expect(puddled(m, off.x, off.z, 1)).toBe(false)
  }
  expect(light).toBeGreaterThan(0)
  expect(hard).toBeGreaterThan(light)
  expect(hard / all).toBeLessThan(0.7)
})

test('a deck or a roof is what it is made of, wet only where the rain can reach it, and holds no puddle', () => {
  const [home, m, isle] = lands
  const jetty = home.props.find((p) => p.kind === 'jetty')!.p
  expect(at(home, jetty, 0)).toEqual({ made: 'wood', wet: 0, water: 'none', y: jetty.y })
  expect(at(home, jetty, 0.8)).toEqual({ made: 'wood', wet: 1, water: 'none', y: jetty.y })
  const post = m.props.find((p) => p.kind === 'lookout')!,
    deck = post.p.clone()
  deck.y += post.h
  // under its sheet roof the lookout stays dry in the storm
  expect(at(m, deck, 1)).toMatchObject({ made: 'metal', wet: 0, water: 'none' })
  const tomb = m.props.find((p) => p.kind === 'tomb')!.p
  const inside = new V(tomb.x, m.floorBelow(tomb.x, tomb.y + 1, tomb.z), tomb.z)
  expect(at(m, inside, 1).wet).toBe(0)
  const causeway = new V(0, 0, -60)
  expect(at(isle, causeway, 0)).toMatchObject({ made: 'stone', wet: 0, water: 'none' })
  expect(at(isle, causeway, 0.5)).toMatchObject({ made: 'stone', wet: 1, water: 'none' })
})

test('the black water in the cave is water, and the floor beyond it is dry stone', () => {
  const m = lands[1],
    hole = skylight(m)!
  expect(at(m, new V(hole.x, m.ground(hole.x, hole.z), hole.z), 0).water).toBe('puddle')
  const c = Math.cos(hole.yaw),
    s = Math.sin(hole.yaw)
  const x = hole.x + 4.4 * c,
    z = hole.z + 4.4 * s
  expect(at(m, new V(x, m.ground(x, z), z), 1)).toMatchObject({ made: 'stone', wet: 0, water: 'none' })
})

test('the bits a jump or a landing throws are earth in the dry and water in the wet', () => {
  const g = new Run(lands[1], 4)
  g.p.copy(lands[1].along(0.42 * lands[1].length))
  g.progress = 0.42 * lands[1].length
  expect(weather(1, 0.42)!.rain).toBe(0)
  expect(grit(g, 0x998567)).toBe(0x998567)
  g.progress = lands[1].length
  expect(grit(g, 0x998567)).not.toBe(0x998567)
})
