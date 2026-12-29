// Pure gesture logic: no DOM, no three.js, no clock. Callers pass time in ms.

// Pinch = thumb-index distance / palm size. On a real hand, held pinches read 0.14-0.34 and
// relaxed pointing 0.41-0.65, so 0.45 kept a reopened hand "closed" for seconds.
export const GRAB = 0.3
export const RELEASE = 0.4
export const DEBOUNCE = 2 // consecutive samples needed to change state
export const GRACE_MS = 250 // longest dropout that keeps a grab alive
export const ALIGNED_TRAVEL = 0.88 // share of the left-to-right path that counts as lined up
export const DWELL_MS = 300 // open hover needed to arm a deliberate press
export const HOLD_MS = 150 // pinch hold needed to fire it
export const MOUSE = 'mouse'

// Pinching curls the fingertip well away from what it was pointing at, often within two samples.
// So the cursor rides on the knuckle from the moment the fingers start to close until they reopen.
const POSE_MS = 400 // how far back to look for the pointing pose
const CLOSING = 0.9 // below this share of that pose's pinch ratio, the fingers are closing
const THAW_MS = 150 // easing back to the fingertip after reopening

// "Travel" is how far across the hand has moved (0..1). "Progress" is the fold angle / 180 degrees.
// Converting between them keeps the paper corner under the hand.
export const travelToProgress = (t) => Math.acos(1 - 2 * Math.min(1, Math.max(0, t))) / Math.PI
export const progressToTravel = (p) => (1 - Math.cos(p * Math.PI)) / 2

// `h.held` is the cursor's offset from the knuckle while held. `h.slip` is what is left of the
// difference between cursor and fingertip after letting go of it.
function cursor(h, tip, knuckle, pinch, changing, now) {
  h.recent = h.recent.filter((r) => now - r.at <= POSE_MS)
  const peak = Math.max(...h.recent.map((r) => r.pinch))
  const closing = h.state === 'open' && (changing || pinch < peak * CLOSING)
  let at
  if (h.state === 'closed' || closing) {
    // Hold the pose from just before the fingers began to close.
    h.held ??= h.recent.findLast((r) => r.pinch >= peak * 0.95) ?? { x: tip.x - knuckle.x, y: tip.y - knuckle.y }
    at = { x: knuckle.x + h.held.x, y: knuckle.y + h.held.y }
    h.slip = { x: at.x - tip.x, y: at.y - tip.y }
  } else {
    if (!h.held) {
      const left = Math.exp((h.at - now) / THAW_MS)
      h.slip = { x: h.slip.x * left, y: h.slip.y * left }
    }
    h.held = null
    at = { x: tip.x + h.slip.x, y: tip.y + h.slip.y }
  }
  h.recent.push({ at: now, pinch, x: at.x - knuckle.x, y: at.y - knuckle.y })
  return at
}

// Turns raw samples into per-hand states: 'open', 'closed', or 'stale' (not yet seen open, so
// it cannot start a pinch). `pressed` and `released` are true for one update only.
// Samples are { id, x, y, knuckle: { x, y }, pinch }, with x, y the fingertip. The x, y returned
// are the cursor: the fingertip while pointing, held steady against the knuckle during a pinch.
export function createPinch() {
  const seen = new Map()
  return {
    clear: () => seen.clear(),
    update(hands, now) {
      for (const [id, h] of seen) if (!hands.some((s) => s.id === id)) h.missed = true
      const out = hands.map(({ id, x: tipX, y: tipY, knuckle, pinch }) => {
        let h = seen.get(id)
        const expired = !h || now - h.at > GRACE_MS
        const gap = expired || h.missed
        let pressed = false
        let released = false
        if (gap) {
          const stillClosed = !expired && h.state === 'closed' && pinch <= RELEASE
          h = stillClosed ? { ...h, missed: false, count: 0 } : { state: 'stale', count: 0, recent: [], slip: { x: 0, y: 0 }, at: now }
          seen.set(id, h)
        }
        const changing = h.state === 'open' ? pinch < GRAB : pinch > RELEASE
        const { x, y } = cursor(h, { x: tipX, y: tipY }, knuckle, pinch, changing, now)
        if (!changing) h.count = 0
        else {
          if (++h.count === 1) Object.assign(h, { startX: x, startY: y })
          if (h.count >= DEBOUNCE) {
            pressed = h.state === 'open'
            released = h.state === 'closed'
            h.state = pressed ? 'closed' : 'open'
            h.count = 0
          }
        }
        h.at = now
        // startX/startY: where the hand was when the pinch began, before the debounce.
        return { id, x, y, state: h.state, changing: h.count > 0, gap, pressed, released, startX: h.startX, startY: h.startY }
      })
      for (const [id, h] of seen) if (now - h.at > GRACE_MS) seen.delete(id)
      return out
    },
  }
}

// idle -> dragging -> settling -> committed, or returning -> idle after an early release.
// Tracking loss: dragging -> lost (short grace) -> paused, which a fresh pinch resumes.
export function createFold() {
  let offset = 0
  let lostAt = 0
  const f = {
    phase: 'idle',
    progress: 0,
    target: 0,
    owner: null,
    commits: 0,
    get aligned() {
      return f.phase === 'dragging' && progressToTravel(f.target) >= ALIGNED_TRAVEL
    },
    get grabbable() {
      return ['idle', 'returning', 'paused'].includes(f.phase)
    },
    grab(id, travel) {
      if (!f.grabbable) return
      offset = progressToTravel(f.progress) - travel
      Object.assign(f, { phase: 'dragging', owner: id, target: f.progress })
    },
    move(id, travel) {
      if (id !== f.owner) return
      f.phase = 'dragging'
      f.target = travelToProgress(travel + offset)
    },
    release(id) {
      if (id !== f.owner) return
      const done = f.aligned
      Object.assign(f, { phase: done ? 'settling' : 'returning', target: done ? 1 : 0, owner: null })
    },
    lose(now) {
      if (f.phase !== 'dragging') return
      lostAt = now
      Object.assign(f, { phase: 'lost', target: f.progress })
    },
    pause() {
      if (f.owner === null) return
      Object.assign(f, { phase: 'paused', target: f.progress, owner: null })
    },
    reset() {
      Object.assign(f, { phase: 'idle', progress: 0, target: 0, owner: null })
    },
    // One tracker update. overHandle(x, y) and travel(x) come from the scene projection.
    hands(pointers, now, { overHandle, travel }) {
      if (f.owner !== null && f.owner !== MOUSE) {
        const p = pointers.find((q) => q.id === f.owner)
        if (!p) f.lose(now)
        else if (p.released) f.release(p.id)
        else if (p.state !== 'closed') f.pause()
        else if (!p.changing) f.move(p.id, travel(p.x)) // hold still while the fingers are opening
      }
      for (const p of pointers) {
        if (p.pressed && overHandle(p.startX, p.startY)) f.grab(p.id, travel(p.startX))
      }
    },
    tick(now, dt, instant = false) {
      if (f.phase === 'lost' && now - lostAt > GRACE_MS) f.pause()
      const tau = f.phase === 'dragging' ? 35 : 110
      f.progress += (f.target - f.progress) * (instant ? 1 : 1 - Math.exp(-dt / tau))
      if (Math.abs(f.target - f.progress) > 0.002) return
      f.progress = f.target
      if (f.phase === 'returning') f.phase = 'idle'
      if (f.phase === 'settling') {
        f.phase = 'committed'
        f.commits++
      }
    },
  }
  return f
}

// A press that folding real paper should not trigger: hover open, then pinch and hold in place.
// Each hand is judged separately. targetAt(pointer, current) returns the control under the hand,
// or null; `current` lets it be more forgiving once a hand is on a control.
export function createDeliberatePress() {
  const hands = new Map()
  return {
    clear: () => hands.clear(),
    // Furthest stage any hand has reached on this control, for feedback.
    stage(target) {
      const stages = [...hands.values()].filter((h) => h.target === target).map((h) => h.stage)
      return ['pressing', 'armed', 'hover', 'spent'].find((s) => stages.includes(s)) ?? 'idle'
    },
    // Returns the controls pressed by this update.
    update(pointers, now, targetAt) {
      const fired = []
      for (const id of hands.keys()) if (!pointers.some((p) => p.id === id)) hands.delete(id)
      for (const p of pointers) {
        const old = hands.get(p.id)
        const target = p.gap ? null : targetAt(p, old?.target)
        const h = old?.target === target ? old : undefined // moving to another control starts over
        if (!h) hands.delete(p.id)
        if (!target) continue
        const go = (stage) => hands.set(p.id, { target, stage, since: now })
        const held = h ? now - h.since : 0
        if (p.state === 'open') {
          if (!h || h.stage === 'pressing' || h.stage === 'spent') go('hover')
          else if (h.stage === 'hover' && held >= DWELL_MS) go('armed')
        } else if (h?.stage === 'hover') hands.delete(p.id)
        else if (h?.stage === 'armed') go('pressing')
        else if (h?.stage === 'pressing' && held >= HOLD_MS) {
          go('spent')
          fired.push(target)
        }
      }
      return fired
    },
  }
}
