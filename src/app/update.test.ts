import { expect, test } from 'bun:test'
import { entryOf, newer } from './update'

const page = (name: string) => `<script type="module" crossorigin src="./assets/index-${name}.js"></script>`

test('a page naming another script is a newer game; the same page, a broken one and one already tried are not', () => {
  const running = entryOf('https://example.com/assets/index-bUr_p-hC.js')
  expect(running).toBe('/assets/index-bUr_p-hC.js')
  expect(newer(running, page('bUr_p-hC'), null)).toBeUndefined()
  expect(newer(running, page('new1'), null)).toBe('/assets/index-new1.js')
  expect(newer(running, page('new1'), '/assets/index-new1.js')).toBeUndefined()
  expect(newer(running, page('new2'), '/assets/index-new1.js')).toBe('/assets/index-new2.js')
  expect(newer(running, 'Bad gateway', null)).toBeUndefined()
  expect(newer(undefined, page('new1'), null)).toBeUndefined()
})
