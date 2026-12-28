import test from 'node:test'
import assert from 'node:assert/strict'
import { createPinch, createFold, createDeliberatePress, GRAB, RELEASE } from '../src/gesture.js'

const OPEN = 0.8
const SHUT = 0.1
const FRAME = 33

// Handle starts at x=0 and its destination is x=1, so x is hand travel.
function rig() {
  const pinch = createPinch()
  const fold = createFold()
  const next = createDeliberatePress()
  const r = { fold, now: 0, presses: 0, nexts: 0, replays: 0 }
  const handleX = () => (1 - Math.cos(fold.progress * Math.PI)) / 2
  // hands: [id, x, pinch] tuples. Next occupies x in 2..3 and Replay 3..4.
  r.frame = (...hands) => {
    r.now += FRAME
    const ps = pinch.update(hands.map(([id, x, p]) => ({ id, x, y: 0, pinch: p })), r.now)
    r.presses += ps.filter((p) => p.pressed).length
    fold.hands(ps, r.now, { overHandle: (x) => Math.abs(x - handleX()) < 0.1, travel: (x) => x })
    const targetAt = ({ x }) => (x >= 2 && x < 3 ? 'next' : x >= 3 && x < 4 ? 'replay' : null)
    for (const t of next.update(ps, r.now, targetAt)) r[t + 's']++
    fold.tick(r.now, FRAME)
  }
  r.repeat = (n, ...hands) => { for (let i = 0; i < n; i++) r.frame(...hands) }
  r.grab = (id = 1, x = 0) => { r.repeat(3, [id, x, OPEN]); r.repeat(3, [id, x, SHUT]) }
  r.drag = (from, to, id = 1) => {
    for (let i = 1; i <= 10; i++) r.frame([id, from + ((to - from) * i) / 10, SHUT])
    r.repeat(10, [id, to, SHUT])
  }
  return r
}

test('grab, drag and release while aligned commits exactly once', () => {
  const r = rig()
  r.grab()
  assert.equal(r.fold.phase, 'dragging')
  r.drag(0, 0.5)
  assert.ok(Math.abs(r.fold.progress - 0.5) < 0.01)
  r.drag(0.5, 0.97)
  assert.equal(r.fold.aligned, true)
  r.repeat(60, [1, 0.97, OPEN])
  assert.equal(r.fold.phase, 'committed')
  assert.equal(r.fold.progress, 1)
  r.repeat(5, [1, 1, SHUT]) // pinching the finished corner does nothing
  r.repeat(5, [1, 1, OPEN])
  assert.equal(r.fold.commits, 1)
  assert.equal(r.fold.phase, 'committed')
  r.fold.reset()
  assert.equal(r.fold.phase, 'idle')
})

test('grabbing off-centre does not make the paper jump', () => {
  const r = rig()
  r.grab(1, 0.08)
  r.repeat(5, [1, 0.08, SHUT])
  assert.equal(r.fold.progress, 0)
})

test('early release returns to the start', () => {
  const r = rig()
  r.grab()
  r.drag(0, 0.6)
  r.repeat(60, [1, 0.6, OPEN])
  assert.equal(r.fold.phase, 'idle')
  assert.equal(r.fold.progress, 0)
  assert.equal(r.fold.commits, 0)
})

test('a closed hand entering the handle does not grab', () => {
  const r = rig()
  r.repeat(5, [1, 0.6, SHUT]) // arrives already pinched
  r.repeat(5, [1, 0, SHUT])
  assert.equal(r.fold.phase, 'idle')
  r.repeat(3, [1, 0.6, OPEN]) // pinches elsewhere, then carries it in
  r.repeat(3, [1, 0.6, SHUT])
  r.repeat(5, [1, 0, SHUT])
  assert.equal(r.fold.phase, 'idle')
})

test('jitter around either threshold neither grabs nor releases', () => {
  const r = rig()
  r.repeat(3, [1, 0, OPEN])
  for (let i = 0; i < 20; i++) r.frame([1, 0, GRAB + (i % 2 ? 0.02 : -0.02)])
  assert.equal(r.fold.phase, 'idle')
  r.repeat(3, [1, 0, SHUT])
  for (let i = 0; i < 20; i++) r.frame([1, 0, RELEASE + (i % 2 ? 0.02 : -0.02)])
  assert.equal(r.fold.phase, 'dragging')
  assert.equal(r.presses, 1)
})

test('short dropout keeps the grab, frozen while missing', () => {
  const r = rig()
  r.grab()
  r.drag(0, 0.5)
  const at = r.fold.progress
  r.repeat(5)
  assert.equal(r.fold.phase, 'lost')
  assert.equal(r.fold.progress, at)
  r.frame([1, 0.5, SHUT])
  assert.equal(r.fold.phase, 'dragging')
})

test('long loss pauses, then a fresh pinch at the frozen corner resumes', () => {
  const r = rig()
  r.grab()
  r.drag(0, 0.5)
  const at = r.fold.progress
  r.repeat(20)
  assert.equal(r.fold.phase, 'paused')
  r.repeat(5, [2, 0.5, SHUT]) // returns still pinched: not a fresh pinch
  assert.equal(r.fold.phase, 'paused')
  r.grab(2, 0) // wrong place: the corner is no longer there
  assert.equal(r.fold.phase, 'paused')
  r.grab(2, 0.52)
  assert.equal(r.fold.phase, 'dragging')
  assert.ok(Math.abs(r.fold.progress - at) < 0.001)
  r.drag(0.52, 1, 2)
  r.repeat(60, [2, 1, OPEN])
  assert.equal(r.fold.commits, 1)
})

test('an open first sample after a gap is a pause, even when aligned', () => {
  const r = rig()
  r.grab()
  r.drag(0, 1)
  r.repeat(2)
  r.repeat(30, [1, 1, OPEN])
  assert.equal(r.fold.phase, 'paused')
  assert.equal(r.fold.commits, 0)
})

test('one sustained pinch across several targets presses once', () => {
  const r = rig()
  r.repeat(3, [1, 5, OPEN])
  for (const x of [5, 0, 2.5, 5]) r.repeat(20, [1, x, SHUT])
  assert.equal(r.presses, 1)
  assert.equal(r.fold.phase, 'idle')
  assert.equal(r.nexts, 0)
  assert.equal(r.replays, 0)
})

test('Next fires once per deliberate press and must reopen to fire again', () => {
  const r = rig()
  r.repeat(15, [1, 2.5, OPEN])
  r.repeat(60, [1, 2.5, SHUT])
  assert.equal(r.nexts, 1)
  r.repeat(15, [1, 2.5, OPEN])
  r.repeat(10, [1, 2.5, SHUT])
  assert.equal(r.nexts, 2)
})

test('either hand can press Next while the other holds paper', () => {
  const r = rig()
  r.repeat(15, [1, 5, SHUT], [2, 2.5, OPEN])
  r.repeat(10, [1, 5, SHUT], [2, 2.5, SHUT])
  assert.equal(r.nexts, 1)
})

test('paper-folding motions never press Next', () => {
  const r = rig()
  r.repeat(5, [1, 5, OPEN], [2, 6, OPEN])
  r.repeat(5, [1, 5, SHUT], [2, 6, SHUT])
  r.repeat(30, [1, 2.5, SHUT], [2, 6, SHUT]) // pinched elsewhere, dragged over
  r.repeat(5, [2, 6, SHUT]) // occluded
  r.repeat(30, [3, 2.5, SHUT], [2, 6, SHUT]) // returns already pinched over the button
  r.repeat(4, [3, 2.5, OPEN]) // too short a hover
  r.repeat(30, [3, 2.5, SHUT])
  r.repeat(15, [3, 2.5, OPEN])
  r.repeat(4, [3, 2.5, SHUT]) // tap without the hold
  r.repeat(4, [3, 2.5, OPEN])
  r.repeat(15, [3, 2.5, OPEN])
  r.repeat(3, [3, 2.5, SHUT])
  r.repeat(20, [3, 5, SHUT]) // leaves mid-hold
  for (let i = 0; i < 40; i++) r.frame([4, i % 8 < 4 ? 2.5 : 4, i % 6 < 3 ? OPEN : SHUT])
  assert.equal(r.nexts, 0)
  assert.equal(r.replays, 0)
})

test('each control needs its own deliberate press', () => {
  const r = rig()
  r.repeat(15, [1, 2.5, OPEN]) // armed on Next
  r.repeat(20, [1, 3.5, SHUT]) // pinch lands on Replay
  assert.deepEqual([r.nexts, r.replays], [0, 0])
  r.repeat(15, [1, 3.5, OPEN])
  r.repeat(10, [1, 3.5, SHUT])
  assert.deepEqual([r.nexts, r.replays], [0, 1])
  r.repeat(20, [1, 2.5, SHUT]) // still pinched, carried to Next
  assert.deepEqual([r.nexts, r.replays], [0, 1])
})

test('a pinch that switches modes does nothing in the new mode', () => {
  const pinch = createPinch()
  const fold = createFold()
  const press = createDeliberatePress()
  let now = 0
  let presses = 0
  // The new mode puts a deliberate control and the fold handle right under the hand.
  const run = (n, p) => {
    let fired = 0
    for (let i = 0; i < n; i++) {
      const ps = pinch.update([{ id: 1, x: 0, y: 0, pinch: p }], (now += FRAME))
      presses += ps.filter((q) => q.pressed).length
      fold.hands(ps, now, { overHandle: () => switched, travel: (x) => x })
      fired += press.update(ps, now, () => 'button').length
    }
    return fired
  }
  let switched = false
  run(15, OPEN)
  assert.equal(run(10, SHUT), 1) // the press that switches modes
  switched = true
  press.clear()
  assert.equal(run(60, SHUT), 0)
  assert.equal(presses, 1)
  assert.equal(fold.phase, 'idle')
})
