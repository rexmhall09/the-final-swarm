import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8')
const source = readFileSync(new URL('./interface.ts', import.meta.url), 'utf8')

// Every rule's selectors and what it declares, comments aside.
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
  selectors: sel.split(',').map((s) => s.trim()),
  body,
}))

test('the reticle gauges hide themselves, and nothing else that borrows their names', () => {
  // The gauges are `.heat` and `.lift` groups inside the reticle. A bare `.lift` rule once hid the Jump pad, which
  // carries a class for owning a Lift drone, while it stayed tappable.
  const hiding = rules.filter((r) => /opacity:\s*0\s*;/.test(r.body))
  for (const r of hiding)
    for (const s of r.selectors) if (/(^|[\s.>+~])(lift|heat)(?![\w-])/.test(s)) expect(s).toMatch(/^\.reticle /)
  const pad = /flag\('padLiftOn', e\.jumpPad, '([\w-]+)'/.exec(source)![1]
  expect(pad).not.toMatch(/^(lift|heat|on)$/)
  // The class is still styled, so the pad shows the teal rim for a Lift drone, and no rule can hide it.
  expect(css).toContain(`.pad.jump.${pad} .rim path`)
  for (const r of rules)
    for (const s of r.selectors)
      if (s.includes(`.${pad}`)) expect(r.body).not.toMatch(/opacity:\s*0\s*;|display:\s*none/)
})

test('the cue for movement held through a fall is a status line, in the words of the input, only while playing', () => {
  // It is the last of the status lines, and the other five keep their places.
  const lines = [...source.matchAll(/<p class="states">([\s\S]*?)<\/p>/g)][0][1]
  const spans = lines.split(/(?=<span>|<span class="steady">)/)
  expect(spans.length).toBe(6)
  expect(spans[5]).toContain('Release keys to move')
  expect(spans[5]).toContain('Lift thumb to move')
  // It follows what the run says, is switched off whenever the run is not being played, and is set before the
  // update leaves early for a run that is over or crossing, so it cannot be left lit.
  const flag = source.indexOf(`flag('steady', this.states[5]`)
  expect(flag).toBeGreaterThan(0)
  expect(flag).toBeLessThan(source.indexOf('if (!g.active || this.mode'))
  expect(source.slice(flag, flag + 200)).toMatch(/g\.held && g\.active && this\.mode === 'play'/)
  // Touch shows the thumb, keys show the keys, and a pause hides it without forgetting it.
  expect(css).toMatch(/\.touch \.steady \.k[\s\S]*?display: none/)
  expect(css).toMatch(/\.touch \.steady \.t[\s\S]*?display: inline/)
  expect(css).toMatch(/\[data-mode='pause'\] \.steady[\s\S]*?display: none/)
})

test('a guardian’s bar is marked where its fight changes, and says how it stands', () => {
  // A third and two thirds: enraged() and TORN (session.ts), and the stages in guardians.ts.
  const marks = rules.find((r) => r.selectors.includes('.guard .bar::after'))!.body
  expect([...marks.matchAll(/calc\(([\d.]+)% - 1px\)/g)].map((m) => Math.round(+m[1] * 3))).toEqual([100, 200])
  // It is measured on the same span as the fill it marks.
  expect(marks).toContain(/inset: [^;]+;/.exec(rules.find((r) => r.selectors.includes('.guard .bar i'))!.body)![0])
  expect(source).toContain(`reels ? 'Hit it now' : torn ? 'Plating torn' : enraged(boss) ? 'Raging' : ''`)
})

test('what comes up under the compass is stacked, so nothing in it can cover the rest', () => {
  const brow = /<div class="brow">([\s\S]*?)\n  <\/div>\n/.exec(source)![1]
  const at = ['guard', 'siege', 'prize', 'lesson'].map((c) => brow.indexOf(`class="${c}"`))
  expect(at.every((n) => n >= 0)).toBe(true)
  expect(at).toEqual([...at].sort((a, b) => a - b))
  // Placed from the top one by one they would run into each other again: only the stack is.
  for (const r of rules)
    if (r.selectors.some((s) => /(^|[\s>)])\.(guard|siege|prize|lesson)(\.on)?$/.test(s)))
      expect(r.body, r.selectors.join()).not.toMatch(/(^|[\s;])top:/)
})

test('a guardian in view hides only its own mark while the compass points at anything else', () => {
  const hides = rules.filter((r) => /opacity:\s*0\s*;/.test(r.body)).flatMap((r) => r.selectors)
  expect(hides).toContain('.way.seen .goal')
  expect(hides).toContain('.way.seen:not(.pinned')
  expect(hides).not.toContain('.way.seen')
})
