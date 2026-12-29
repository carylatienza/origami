import test from 'node:test'
import assert from 'node:assert/strict'
import { createIdentity } from '../src/tracker.js'

const hand = (x, side = 'Right') => ({ palm: { x, y: 0.5 }, size: 0.15, side, pinch: 0.1, confidence: 1, thumb: { x, y: 0.4 }, index: { x, y: 0.4 }, knuckle: { x, y: 0.45 } })
const ids = (hands) => hands.map((h) => h.id)

test('a moving hand keeps its id through brief dropouts and page stalls', () => {
  const update = createIdentity()
  const [id] = ids(update([hand(0.2)], 0))
  assert.deepEqual(ids(update([hand(0.25)], 33)), [id])
  update([], 66)
  assert.deepEqual(ids(update([hand(0.3)], 200)), [id])
  assert.deepEqual(ids(update([hand(0.3)], 600)), [id]) // no frames in between
})

test('a hand missing over 250 ms or jumping far gets a new id', () => {
  const update = createIdentity()
  const [id] = ids(update([hand(0.2)], 0))
  update([], 33)
  const [back] = ids(update([hand(0.2)], 300))
  assert.notEqual(back, id)
  assert.notEqual(ids(update([hand(0.8)], 333))[0], back)
})

test('two hands keep their ids when the model reorders them', () => {
  const update = createIdentity()
  const [a, b] = ids(update([hand(0.2), hand(0.7, 'Left')], 0))
  assert.deepEqual(ids(update([hand(0.7, 'Left'), hand(0.2)], 33)), [b, a])
})

test('a hand never inherits the id of another', () => {
  // The other hand arrives just where a hand vanished.
  let update = createIdentity()
  const [id] = ids(update([hand(0.3)], 0))
  update([], 33)
  assert.notEqual(ids(update([hand(0.32, 'Left')], 66))[0], id)
  // Two hands of the same reported side meet, then one is hidden.
  update = createIdentity()
  const both = ids(update([hand(0.4), hand(0.52)], 0))
  assert.ok(!both.includes(ids(update([hand(0.46)], 33))[0]))
})

test('cursor is steady at rest and close behind a moving hand', () => {
  const update = createIdentity()
  let out
  const rest = []
  for (let i = 0; i < 60; i++) { [out] = update([hand(0.3 + (i % 2 ? 0.004 : -0.004))], i * 33); if (i > 20) rest.push(out.x) }
  assert.ok(Math.max(...rest) - Math.min(...rest) < 0.004)
  let x = 0.3
  for (let i = 60; i < 80; i++) [out] = update([hand((x += 0.02))], i * 33) // 0.6 frame widths per second
  assert.ok(x - out.x < 0.02, `lag ${x - out.x}`)
})
