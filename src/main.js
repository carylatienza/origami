import { createPaper } from './paper.js'
import { createPinch, createFold, createDeliberatePress, progressToTravel, GRACE_MS, MOUSE } from './gesture.js'

const $ = (id) => document.getElementById(id)
const body = document.body
const video = $('video')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

const DEMO_MS = 2600
const DEMO_DELAY_MS = 700
const HANDLE_RADIUS = 64
// The part of the camera frame that maps to the whole window. The bottom margin is larger
// because the palm must stay in frame below the fingertip.
const REGION = { left: 0.15, top: 0.1, width: 0.7, height: 0.6 }

const paper = createPaper($('stage'))
const pinch = createPinch()
const fold = createFold()
const press = createDeliberatePress()

let mode = 'screen'
let demoStart = 0
let nexts = 0
let retrying = false
let mouse = null

// ---- Camera ----

let stream = null
let tracker = null
let session = 0 // bumped on every start and stop, so late async results can be discarded
let pointers = []
let lastResult = 0
let trackerMs = 0

const PROBLEMS = {
  NotAllowedError: 'Camera access is blocked. Allow the camera for this page in your browser’s address bar, then try again.',
  NotFoundError: 'No camera found. Connect one, then try again.',
  NotReadableError: 'The camera is busy. Close other apps that are using it, then try again.',
}

async function start() {
  if (body.dataset.camera !== 'off') return
  const mine = ++session
  setCamera('starting')
  let media
  try {
    if (!navigator.mediaDevices) throw new Error('This page needs https or localhost to use the camera.')
    media = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
    })
    if (mine !== session) return media.getTracks().forEach((t) => t.stop())
    stream = media
    media.getVideoTracks()[0].addEventListener('ended', () => {
      if (mine === session) stop('The camera disconnected. Reconnect it, then try again.')
    })
    video.srcObject = media
    await video.play()
    $('loading').textContent = 'Loading hand tracking. The first time can take up to 20 seconds.'
    const { createTracker } = await import('./tracker.js')
    const created = await createTracker()
    if (mine !== session) return created.close()
    tracker = created
    lastResult = performance.now()
    $('feed').style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`
    // Still 'starting': track() turns the lesson on with the first result.
  } catch (error) {
    if (mine !== session) return
    console.error(error)
    stop(PROBLEMS[error.name] ?? (media ? 'Hand tracking could not load. Check your connection, then try again.' : `The camera could not start. ${error.message}`))
  }
}

// With a problem, the fold stays paused where it was. Without one, the player chose to leave.
function stop(problem = '') {
  session++
  stream?.getTracks().forEach((t) => t.stop())
  tracker?.close()
  stream = tracker = video.srcObject = null
  loseHands()
  fold.pause()
  if (!problem) {
    setMode('screen')
    fold.reset()
  }
  setCamera('off', problem)
}

function setCamera(state, problem = '') {
  body.dataset.camera = state
  $('problem').textContent = problem
  $('enable').disabled = state === 'starting'
  $('enable').textContent = state === 'starting' ? 'Starting camera…' : problem ? 'Try again' : 'Enable camera'
  $('cancel').hidden = state !== 'starting'
  $('loading').textContent = state === 'starting' ? 'Waiting for the camera. Choose Allow if your browser asks.' : ''
  if (state === 'off') $('enable').focus()
}

function loseHands() {
  pointers = []
  pinch.clear()
  press.clear()
  if (fold.owner !== MOUSE) fold.pause()
}

$('enable').onclick = start
$('cancel').onclick = $('stop').onclick = () => stop()
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return
  loseHands()
  fold.pause()
})

// ---- Input: hands and mouse drive the same fold ----

const overHandle = (x, y) => {
  const h = paper.handle(fold.progress)
  return mode === 'screen' && Math.hypot(x - h.x, y - h.y) < HANDLE_RADIUS
}
const travel = (x) => {
  const from = paper.handle(0).x
  return (x - from) / (paper.handle(1).x - from)
}
const inBox = (el, { x, y }, pad) => {
  const r = el.getBoundingClientRect()
  return x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad
}
const buttonAt = (x, y) => document.elementFromPoint(x, y)?.closest('button:enabled')

// Camera frame (0..1) to window pixels.
const toWindow = ({ x, y }) => ({
  x: ((x - REGION.left) / REGION.width) * innerWidth,
  y: ((y - REGION.top) / REGION.height) * innerHeight,
})

function track(now) {
  let result
  try {
    result = tracker.detect(video, now)
  } catch (error) {
    console.error(error)
    return stop('Hand tracking stopped. Try again.')
  }
  const starting = body.dataset.camera === 'starting'
  if (!result) {
    if (starting && now - lastResult > 5000) return stop('The camera is not sending a picture. Check it, then try again.')
    if (now - lastResult > GRACE_MS) loseHands()
    return
  }
  lastResult = performance.now()
  trackerMs = result.ms
  if (starting) setCamera('on')
  pointers = pinch.update(result.hands.map((h) => ({ id: h.id, pinch: h.pinch, ...toWindow(h), knuckle: toWindow(h.knuckle) })), now)

  fold.hands(pointers, now, { overHandle, travel })

  // Folding real paper is full of pinches, so every button there needs a deliberate press.
  // The mode is settled before any click, so one pinch cannot act in both modes.
  if (mode === 'paper') {
    // Once a hand is on a button, allow for the fingertip shifting as it pinches.
    const targetAt = (p, current) =>
      buttonAt(p.x, p.y) ?? (current?.matches(':enabled') && inBox(current, p, 24) ? current : null)
    for (const button of press.update(pointers, now, targetAt)) button.click()
  } else {
    for (const p of pointers) if (p.pressed) buttonAt(p.startX, p.startY)?.click()
  }
}

const stage = $('stage')
stage.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0 || body.dataset.camera !== 'on' || !overHandle(e.clientX, e.clientY)) return
  stage.setPointerCapture(e.pointerId)
  fold.grab(MOUSE, travel(e.clientX))
})
stage.addEventListener('pointermove', (e) => {
  mouse = { x: e.clientX, y: e.clientY }
  if (e.isPrimary) fold.move(MOUSE, travel(e.clientX))
})
stage.addEventListener('pointerup', (e) => e.isPrimary && fold.release(MOUSE))
stage.addEventListener('pointerleave', () => { mouse = null })
stage.addEventListener('lostpointercapture', () => { if (fold.owner === MOUSE) fold.pause() })

// ---- Lesson ----

function replay() {
  demoStart = performance.now() + DEMO_DELAY_MS
  nexts = 0
}

function setMode(value) {
  if (value === mode) return
  mode = body.dataset.mode = value
  for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.modeButton === mode)
  fold.reset()
  press.clear()
  retrying = false
  replay()
}

for (const b of $('modes').children) b.onclick = () => setMode(b.dataset.modeButton)
$('again').onclick = () => { fold.reset(); retrying = false }
$('replay').onclick = replay
$('next').onclick = () => { nexts++ }

function instruction(demo) {
  if (mode === 'paper') {
    if (demo < 1) return 'Watch the left edge fold over to meet the right edge.'
    if (nexts) return 'Step confirmed. Your sheet is folded in half.'
    return 'Fold your own sheet to match. When it looks like this, point at Next, then pinch and hold.'
  }
  switch (fold.phase) {
    case 'dragging':
    case 'lost':
      return fold.aligned ? 'The edges line up. Let go to make the fold.' : 'Carry the corner across to the right edge.'
    case 'paused':
      return pointers.length ? 'Pinch the corner again to pick up where you left off.' : 'Bring your hand back.'
    case 'settling':
    case 'committed':
      return 'Fold made. The left edge now sits on the right edge.'
    default:
      return retrying
        ? 'You let go early. Pinch the corner and carry it all the way to the right edge.'
        : 'Pinch the glowing corner and fold it across to the right edge.'
  }
}

const NEXT_HINT = { idle: 'Point here, then pinch', hover: 'Hold still…', armed: 'Now pinch and hold', pressing: 'Keep holding…', spent: 'Confirmed' }

// ---- Drawing ----

const setText = (el, text) => { if (el.textContent !== text) el.textContent = text }
const path = (id, points) => $(id).setAttribute('d', points ? 'M' + points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L') : '')
const dots = [...document.querySelectorAll('.dot')]
const cursors = [...document.querySelectorAll('.cursor')].map((el) => ({ el, id: null, x: 0, y: 0 }))

function drawHands(dt) {
  dots.forEach((el, i) => {
    const p = pointers[i]
    el.style.display = p ? 'block' : 'none'
    if (!p) return
    // The same point as the desk cursor, so the two always agree.
    el.style.left = `${(REGION.left + (p.x / innerWidth) * REGION.width) * 100}%`
    el.style.top = `${(REGION.top + (p.y / innerHeight) * REGION.height) * 100}%`
    el.classList.toggle('closed', p.state !== 'open')
  })
  cursors.forEach((c, i) => {
    const p = pointers[i]
    c.el.style.display = p ? 'block' : 'none'
    if (!p) return void (c.id = null)
    const x = Math.min(innerWidth, Math.max(0, p.x))
    const y = Math.min(innerHeight, Math.max(0, p.y))
    const k = c.id === p.id ? 1 - Math.exp(-dt / 35) : 1
    c.id = p.id
    c.x += (x - c.x) * k
    c.y += (y - c.y) * k
    c.el.style.transform = `translate(${c.x}px, ${c.y}px)`
    c.el.classList.toggle('closed', p.state !== 'open')
  })
  const pointed = pointers.map((p) => buttonAt(p.x, p.y))
  for (const b of document.querySelectorAll('main button')) {
    b.classList.toggle('pointed', pointed.includes(b))
    b.dataset.stage = press.stage(b)
  }
}

function drawLesson(now) {
  const t = (now - demoStart) / DEMO_MS
  const eased = reducedMotion.matches ? Math.floor(t) : t * t * (3 - 2 * t)
  const demo = t <= 0 ? 0 : t >= 1 ? 1 : eased
  const p = mode === 'paper' ? demo : fold.progress
  const across = progressToTravel(p)
  paper.setProgress(p)

  const interactive = mode === 'screen' && (fold.grabbable || fold.owner !== null)
  const matched = mode === 'paper' ? demo === 1 : fold.aligned || ['settling', 'committed'].includes(fold.phase)
  $('guides').classList.toggle('aligned', matched)
  path('crease', across < 0.5 && paper.crease())
  path('arrow', across < 0.3 && paper.arrow())
  path('target', paper.targetEdge())
  path('moving', paper.movingEdge(p))
  const handle = paper.handle(p)
  $('handle').style.display = interactive ? '' : 'none'
  $('handle').setAttribute('transform', `translate(${handle.x} ${handle.y})`)
  const near = [...pointers, ...(mouse ? [mouse] : [])].some((q) => overHandle(q.x, q.y))
  $('handle').classList.toggle('near', near || fold.owner !== null)
  stage.style.cursor = fold.owner === MOUSE ? 'grabbing' : interactive && mouse && overHandle(mouse.x, mouse.y) ? 'grab' : ''

  if (fold.phase === 'returning') retrying = true
  if (fold.phase === 'settling') retrying = false
  setText($('instruction'), instruction(demo))
  $('next').disabled = demo < 1
  setText($('next').lastChild, NEXT_HINT[press.stage($('next'))])
  const [count, noun] = mode === 'paper' ? [nexts, 'Steps confirmed'] : [fold.commits, 'Folds made']
  setText($('tally'), `${noun}: ${count}`)

  const live = now - lastResult < 1500
  setText($('camera-status'), live ? 'Camera on' : 'Camera picture has stopped')
  setText($('hand-status'), pointers.length ? 'Hand in view' : 'No hand in view')
  $('camera-status').className = live ? 'ok' : ''
  $('hand-status').className = pointers.length ? 'ok' : ''
}

let last = performance.now()
let frames = 0
let fpsSince = last
let fps = 0

function frame() {
  requestAnimationFrame(frame)
  const now = performance.now()
  const dt = Math.min(now - last, 100)
  last = now
  frames++
  if (now - fpsSince >= 1000) {
    fps = Math.round((frames * 1000) / (now - fpsSince))
    frames = 0
    fpsSince = now
  }
  if (tracker) track(now)
  fold.tick(now, dt, reducedMotion.matches && fold.phase !== 'dragging')
  drawLesson(now)
  drawHands(dt)
  paper.render()
  // Read-only snapshot for checks. The app never reads these back.
  Object.assign(body.dataset, {
    phase: fold.phase, progress: fold.progress.toFixed(3), commits: fold.commits, nexts,
    hands: pointers.length, fps, trackerMs: trackerMs.toFixed(1),
  })
}

addEventListener('resize', paper.resize)
paper.resize()
frame()
