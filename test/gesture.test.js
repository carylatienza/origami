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
    const ps = pinch.update(hands.map(([id, x, p]) => ({ id, x, y: 0, knuckle: { x, y: 0 }, pinch: p })), r.now)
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
      const ps = pinch.update([{ id: 1, x: 0, y: 0, knuckle: { x: 0, y: 0 }, pinch: p }], (now += FRAME))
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

// ---- Sequences recorded from a real hand: [seconds, pinch ratio, fingertip x, fingertip y] in window pixels. ----
// The knuckle was not recorded. It is assumed still, which matches a hand pinching in place.

const REAL = {
  // Falls from open to shut in two samples and drops the fingertip about 150 px.
  fast: [[-0.46, 0.80, 1735, 443], [-0.39, 0.80, 1736, 449], [-0.33, 0.81, 1737, 449], [-0.27, 0.80, 1738, 449], [-0.17, 0.79, 1737, 450],
    [-0.09, 0.77, 1736, 454], [-0.04, 0.60, 1729, 492], [0, 0.21, 1710, 584], [0.06, 0.20, 1730, 601], [0.12, 0.44, 1707, 559], [0.18, 0.58, 1701, 512],
    [0.25, 0.65, 1702, 487], [0.35, 0.62, 1705, 481], [0.43, 0.60, 1707, 481]],
  // Falls in one sample from a relaxed pose, and reopens only to about 0.47.
  relaxed: [[-0.43, 0.48, 1717, 453], [-0.39, 0.52, 1718, 442], [-0.33, 0.58, 1722, 429], [-0.24, 0.59, 1721, 420], [-0.16, 0.58, 1719, 419],
    [-0.11, 0.58, 1717, 419], [-0.06, 0.54, 1714, 425], [0, 0.22, 1706, 503], [0.07, 0.17, 1708, 519], [0.14, 0.27, 1703, 516], [0.19, 0.37, 1699, 501],
    [0.29, 0.45, 1700, 477], [0.37, 0.49, 1705, 464], [0.42, 0.48, 1706, 459], [0.46, 0.47, 1706, 457]],
  // Closes gradually over half a second, then holds.
  slow: [[-0.48, 0.61, 1767, 418], [-0.44, 0.62, 1767, 418], [-0.36, 0.62, 1766, 418], [-0.30, 0.61, 1765, 418], [-0.23, 0.52, 1755, 427],
    [-0.16, 0.43, 1744, 442], [-0.08, 0.41, 1739, 449], [0, 0.37, 1734, 459], [0.06, 0.23, 1724, 477], [0.10, 0.20, 1721, 480], [0.18, 0.19, 1720, 477],
    [0.25, 0.20, 1718, 470], [0.31, 0.18, 1716, 463], [0.36, 0.16, 1716, 456], [0.45, 0.16, 1719, 442], [0.51, 0.14, 1723, 427]],
}
const KNUCKLE = { x: 1700, y: 620 }
const play = (samples, shift = () => 0) => {
  const pinch = createPinch()
  return samples.map(([t, ratio, x, y]) => {
    const dx = shift(t)
    return pinch.update([{ id: 1, x: x + dx, y, knuckle: { x: KNUCKLE.x + dx, y: KNUCKLE.y }, pinch: ratio }], 10000 + t * 1000)[0]
  })
}

for (const [name, samples] of Object.entries(REAL)) {
  test(`a real ${name} pinch presses once, where the finger was pointing`, () => {
    const out = play(samples)
    const presses = out.filter((p) => p.pressed)
    assert.equal(presses.length, 1)
    // Aim: where the fingertip was a quarter of a second before the pinch.
    const aim = samples.findLast(([t]) => t <= -0.24)
    const off = (x, y) => Math.hypot(x - aim[2], y - aim[3])
    assert.ok(off(presses[0].startX, presses[0].startY) < 15, `off by ${off(presses[0].startX, presses[0].startY)}`)
    for (const p of out.filter((p) => p.state === 'closed')) assert.ok(off(p.x, p.y) < 15, `held off by ${off(p.x, p.y)}`)
    const raw = samples.find(([, ratio]) => ratio < GRAB)
    assert.ok(off(raw[2], raw[3]) > 40, 'the fingertip itself had left the target')
  })

  test(`the cursor never jumps through a real ${name} pinch`, () => {
    const out = play(samples)
    out.slice(1).forEach((p, i) => {
      const tip = Math.hypot(samples[i + 1][2] - samples[i][2], samples[i + 1][3] - samples[i][3])
      const step = Math.hypot(p.x - out[i].x, p.y - out[i].y)
      assert.ok(step <= Math.max(tip, 45), `step ${step} at ${samples[i + 1][0]}`)
    })
  })
}

test('a pinched cursor follows the hand exactly, then eases back to the fingertip', () => {
  // The relaxed pinch, held for a second while the hand travels 600 px, then reopened.
  const at = (t) => 600 * Math.min(1, Math.max(0, t - 0.1))
  const shut = [...REAL.relaxed.slice(0, 9)]
  for (let t = 0.13; t < 1.2; t += 0.065) shut.push([t, 0.17 + 0.16 * Math.abs(Math.sin(t * 9)), 1708, 519]) // held pinches read up to 0.34
  const open = []
  for (let t = 1.2; t < 2.2; t += 0.065) open.push([t, 0.6, 1720, 420])
  const out = play([...shut, ...open], at)
  const held = out.slice(8, shut.length)
  assert.ok(held.every((p) => p.state === 'closed'))
  held.forEach((p, i) => assert.ok(Math.abs(p.x - held[0].x - (at(shut[i + 8][0]) - at(shut[8][0]))) < 1e-6))
  assert.equal(out.filter((p) => p.released).length, 1)
  assert.ok(Math.hypot(out.at(-1).x - 2320, out.at(-1).y - 420) < 1)
})

test('real pinches on a control press it once each', () => {
  for (const samples of Object.values(REAL)) {
    const pinch = createPinch()
    const press = createDeliberatePress()
    let fired = 0
    // The recorded hover is short, so repeat its first sample, then hold the shut pose.
    const [first] = samples
    const shut = samples.findIndex(([, ratio]) => ratio < GRAB) + 1
    const hover = Array.from({ length: 6 }, (_, i) => [first[0] - (6 - i) * 0.065, ...first.slice(1)])
    const hold = Array.from({ length: 6 }, (_, i) => [samples[shut][0] + (i + 1) * 0.065, ...samples[shut].slice(1)])
    const aim = samples.findLast(([t]) => t <= -0.24)
    for (const [t, ratio, x, y] of [...hover, ...samples.slice(0, shut + 1), ...hold]) {
      const ps = pinch.update([{ id: 1, x, y, knuckle: KNUCKLE, pinch: ratio }], 10000 + t * 1000)
      fired += press.update(ps, 10000 + t * 1000, (p) => (Math.abs(p.y - aim[3]) < 40 ? 'button' : null)).length
    }
    assert.equal(fired, 1)
  }
})

test('relaxed pointing is open, and a hand that reopens only that far is released', () => {
  const pinch = createPinch()
  let now = 0
  const run = (ratios) => ratios.map((r) => pinch.update([{ id: 1, x: 0, y: 0, knuckle: { x: 0, y: 0 }, pinch: r }], (now += 65))[0]).at(-1)
  assert.equal(run([0.45, 0.47, 0.46]).state, 'open')
  assert.equal(run([0.17, 0.16]).state, 'closed')
  assert.equal(run([0.28, 0.34, 0.33, 0.37]).state, 'closed')
  assert.equal(run([0.41, 0.44, 0.44, 0.45]).state, 'open') // recorded: stayed there for five seconds
})
