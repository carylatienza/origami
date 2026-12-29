// End-to-end check with SIMULATED camera input and nothing stubbed:
//   rendered hand footage -> Chrome fake camera -> OpenCV.js -> MediaPipe -> gestures -> fold.
//   npm run verify             starts its own dev server
//   npm run verify -- <url>    uses a running one (npm run dev, or npm run preview after a build)
// SIZE=1536x730 changes the window size. Screenshots and fixtures are saved at the default size only.
// Never opens a real webcam. Scenarios are built from the live handle and button positions.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number)
const isDefault = !process.env.SIZE
const LEAD = 20 // seconds without hands, while the tracker loads
const REGION = { left: 0.15, top: 0.1, width: 0.7, height: 0.6 } // keep equal to src/main.js

let server
let url = process.argv[2]
if (!url) {
  server = await createServer({ root, logLevel: 'error' })
  await server.listen()
  url = server.resolvedUrls.local[0]
}
const origin = new URL(url).origin

const results = []
const check = (name, ok, observed) => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      ${JSON.stringify(observed)}`)
}

// ---- Footage ----

// Records a hand's keyframes from a list of moves. Points are window pixels.
function hand(side, clock = { t: 0 }) {
  const keys = []
  let p
  let state = 'absent'
  const spend = (s, to = p) => {
    keys.push(state === 'absent' ? { t: +clock.t.toFixed(2), state } : {
      t: +clock.t.toFixed(2), state,
      x: +(REGION.left + (p.x / width) * REGION.width).toFixed(4),
      y: +(REGION.top + (p.y / height) * REGION.height).toFixed(4),
    })
    clock.t += s
    p = to
    return api
  }
  const api = {
    side, keys,
    gone: (s) => { state = 'absent'; return spend(s) },
    show: (to, as, s) => { p = to; state = as; return spend(s) },
    hold: (s) => spend(s),
    go: (to, s) => spend(s, to),
    pinch: (s) => { state = 'pinched'; return spend(s) },
    open: (s) => { state = 'open'; return spend(s) },
    get t() { return clock.t },
  }
  return api
}

function footage(name, scenario) {
  const base = isDefault ? `${root}test/fixtures/verify-${name}` : `${tmpdir()}/origami-verify-${name}-${width}x${height}`
  const json = JSON.stringify(scenario, null, 1)
  const stale = () => ['html', 'js'].some((x) => statSync(`${root}scripts/fake-camera.${x}`).mtimeMs > statSync(`${base}.mjpeg`).mtimeMs)
  if (!existsSync(`${base}.mjpeg`) || stale() || !existsSync(`${base}.json`) || readFileSync(`${base}.json`, 'utf8') !== json) {
    writeFileSync(`${base}.json`, json)
    execFileSync(process.execPath, [`${root}scripts/fake-camera.js`, `${base}.json`, `${base}.mjpeg`], { stdio: 'inherit' })
  }
  return `${base}.mjpeg`
}

// ---- Browser ----

const requests = []
const problems = []

// Observes only: samples the app's read-only snapshot each frame and notes every button click.
function observe() {
  window.log = []
  window.clicks = []
  const time = () => document.getElementById('video')?.currentTime ?? 0
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (b) window.clicks.push({ t: +time().toFixed(2), button: b.id || b.dataset.modeButton, byHand: !e.isTrusted })
  }, true)
  const spotOf = (sel, read) => {
    const el = document.querySelector(sel)
    return el.style.display === 'block' ? read(el).map(parseFloat) : null
  }
  const sample = (now) => {
    requestAnimationFrame(sample)
    const d = document.body?.dataset
    if (d?.camera !== 'on') return
    window.log.push({
      now, t: +time().toFixed(2), phase: d.phase, progress: +d.progress, commits: +d.commits, nexts: +d.nexts, hands: +d.hands,
      mode: d.mode, fps: +d.fps, ms: +d.trackerMs, closed: document.querySelectorAll('.cursor.closed').length,
      cursor: spotOf('.cursor', (el) => el.style.transform.match(/-?[\d.]+/g)), dot: spotOf('.dot', (el) => [el.style.left, el.style.top]),
      say: document.getElementById('instruction').textContent,
    })
  }
  requestAnimationFrame(sample)
}

async function open(file) {
  const browser = await chromium.launch({
    channel: 'chrome', headless: false,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${file}`,
      '--enable-features=RunVideoCaptureServiceInBrowserProcess'],
  })
  const context = await browser.newContext({ viewport: { width, height } })
  context.on('request', (r) => requests.push(r.url()))
  const page = await context.newPage()
  page.on('websocket', (w) => requests.push(w.url()))
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  await page.addInitScript(observe)
  await page.goto(url)
  const t0 = Date.now()
  await page.click('#enable')
  await page.waitForFunction(() => document.body.dataset.camera === 'on', null, { timeout: 60000 })
  const cameraTime = await page.evaluate(() => document.getElementById('video').currentTime)
  console.log(`\n-- ${file.split(/[\\/]/).pop()}: ${browser.version()}, tracker ready after ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  if (cameraTime > LEAD - 0.5) throw new Error(`Tracker loaded after the ${LEAD} s lead-in. Run again.`)
  return { browser, page }
}

const reach = (page, t) => page.waitForFunction((t) => document.getElementById('video').currentTime >= t, t, { timeout: 120000, polling: 30 })
const shot = async (page, name) => {
  if (!isDefault) return
  mkdirSync(`${root}docs/screenshots`, { recursive: true })
  await page.screenshot({ path: `${root}docs/screenshots/${name}.png` })
}
const state = (page) => page.evaluate(() => ({ ...document.body.dataset }))
const phases = (log) => log.map((s) => s.phase).filter((p, i, a) => p !== a[i - 1])
const between = (log, a, b) => log.filter((s) => s.t >= a && s.t < b)
const last = (log) => log.at(-1)

// Pinching curls the fingertip away from what it points at. The cursor and the preview dot must stay on it.
function steady(name, log, target, reach) {
  const far = (s) => Math.hypot(s.cursor[0] - target.x, s.cursor[1] - target.y)
  const apart = (s) => Math.hypot(((s.dot[0] / 100 - REGION.left) / REGION.width) * width - s.cursor[0], ((s.dot[1] / 100 - REGION.top) / REGION.height) * height - s.cursor[1])
  const w = log.filter((s) => s.cursor && s.dot)
  const drift = Math.max(...w.map(far))
  const split = Math.max(...w.map(apart))
  check(name, w.some((s) => s.closed) && drift < reach && split < 12, { frames: w.length, closed: w.filter((s) => s.closed).length, furthestPx: +drift.toFixed(1), allowedPx: reach, dotFromCursorPx: +split.toFixed(1) })
}

// ---- 1, 6, 7: no hands. Cue, mouse, stop. Also measures where things are. ----

const spot = {}
{
  const { browser, page } = await open(footage('empty', { seconds: 2, hands: [] }))
  console.log('   GPU:', await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl')
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  }))
  await page.waitForTimeout(500)
  const cue = await page.evaluate(() => Object.fromEntries(['handle', 'crease', 'arrow', 'moving'].map((id) => {
    const el = document.getElementById(id)
    const r = el.getBoundingClientRect()
    const css = getComputedStyle(el)
    return [id, { shown: css.display !== 'none' && css.visibility === 'visible', w: Math.round(r.width), h: Math.round(r.height), arrowhead: el.getAttribute('marker-end') }]
  })))
  check('1 cue: corner, crease and arrow are drawn', ['handle', 'crease', 'arrow', 'moving'].every((k) => cue[k].shown && cue[k].h > 5) && !!cue.arrow.arrowhead, cue)
  await shot(page, '1-cues')

  const handle = () => page.evaluate(() => {
    const [x, y] = document.getElementById('handle').getAttribute('transform').match(/[\d.]+/g).map(Number)
    return { x, y }
  })
  const centre = async (sel) => { const b = await page.locator(sel).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
  spot.start = await handle()
  const [x, y] = await page.evaluate(() => document.getElementById('target').getAttribute('d').match(/[\d.]+/g).map(Number))
  spot.end = { x, y }
  spot.again = await centre('#again')
  spot.paper = await centre('[data-mode-button=paper]')
  spot.empty = { x: width * 0.2, y: height * 0.45 }

  await page.mouse.move(spot.start.x, spot.start.y)
  await page.mouse.down()
  const seen = []
  for (const k of [0.25, 0.5, 0.75, 1]) {
    await page.mouse.move(spot.start.x + (spot.end.x - spot.start.x) * k, spot.start.y, { steps: 6 })
    await page.waitForTimeout(350)
    seen.push(+(await state(page)).progress)
    if (k === 0.5) spot.middle = await handle()
  }
  await page.mouse.up()
  await page.waitForTimeout(1200)
  const s = await state(page)
  check('6 mouse: one drag makes one fold', s.commits === '1' && s.phase === 'committed' && seen.every((p, i) => !i || p > seen[i - 1]), { progress: seen, phase: s.phase, commits: s.commits })

  await page.click('[data-mode-button=paper]')
  await page.waitForTimeout(300)
  spot.next = await centre('#next')
  spot.replay = await centre('#replay')
  spot.screen = await centre('[data-mode-button=screen]')
  spot.stop = await centre('#stop')

  const track = await page.evaluateHandle(() => document.getElementById('video').srcObject.getVideoTracks()[0])
  const before = await track.evaluate((t) => t.readyState)
  await page.click('#stop')
  check('7 Stop camera ends the track', before === 'live' && await track.evaluate((t) => t.readyState === 'ended' && !document.getElementById('video').srcObject),
    { before, after: await track.evaluate((t) => t.readyState), camera: (await state(page)).camera })
  await browser.close()
  console.log('   window px:', JSON.stringify(spot))
}

// ---- 2, 3, 4, 8: one hand, fold on screen ----
{
  const { start, end, middle, again, paper, empty } = spot
  const h = hand('right')
  const at = {}
  const mark = (name) => { at[name] = h.t }
  h.gone(LEAD)
  mark('closed'); h.show(start, 'pinched', 1.5).go(middle, 1).hold(0.4)
  mark('early'); h.open(0.6).go(start, 0.8).hold(0.4).pinch(0.6).go(middle, 1.2).hold(0.5); mark('letGo'); h.open(1.5)
  mark('fold'); h.go(start, 0.8).hold(0.4).pinch(0.5).go(end, 2).hold(0.8); mark('aligned'); h.open(1.6)
  mark('extra'); h.pinch(0.6).open(0.5).go(start, 1).pinch(0.6).open(0.5)
  mark('carry'); h.go(empty, 0.8).hold(0.3).pinch(0.5).go(paper, 1.2).hold(1).open(0.8)
  mark('again'); h.go(again, 1.2).hold(0.6); mark('press'); h.pinch(0.8); mark('lift'); h.open(0.6)
  mark('loss'); h.go(start, 1).hold(0.4).pinch(0.5).go(middle, 1.2).hold(0.5); mark('gone'); h.gone(2)
  mark('back'); h.show(middle, 'open', 0.8); mark('resume'); h.pinch(0.6).go(end, 1.2).hold(0.6).open(1.4)
  mark('over'); h.go(again, 1.2).hold(0.3).pinch(0.6).open(0.6).go(start, 1).hold(0.4).pinch(0.5).go(again, 1.8).hold(0.6).open(1.6)
  mark('end'); h.gone(1)

  const { browser, page } = await open(footage('screen', { seconds: Math.ceil(h.t), hands: [{ side: h.side, keys: h.keys }] }))
  await reach(page, at.letGo - 0.35); await shot(page, '2-mid-drag')
  await reach(page, at.extra - 0.3); await shot(page, '3-committed')
  await reach(page, at.press + 0.4); await shot(page, '7-pinch-on-try-again')
  await reach(page, at.back - 0.8); await shot(page, '4-paused-hand-lost')
  await reach(page, at.end + 0.3)
  const { log, clicks } = await page.evaluate(() => ({ log: window.log, clicks: window.clicks }))
  await browser.close()
  const part = (a, b) => between(log, at[a], at[b])

  let w = part('closed', 'early')
  check('4 a hand that enters pinched does not grab', w.some((s) => s.closed) && w.every((s) => s.phase === 'idle' && s.progress === 0),
    { framesWithClosedHand: w.filter((s) => s.closed).length, phases: phases(w), maxProgress: Math.max(...w.map((s) => s.progress)) })

  w = part('early', 'fold')
  check('3 early release returns to the start', Math.max(...w.map((s) => s.progress)) > 0.3 && last(w).progress === 0 && last(w).commits === 0 && phases(w).includes('returning'),
    { phases: phases(w), peak: Math.max(...w.map((s) => s.progress)), end: last(w).progress, commits: last(w).commits, say: last(w).say })

  w = part('fold', 'extra')
  const drag = w.filter((s) => s.phase === 'dragging')
  const jump = Math.max(...drag.slice(1).map((s, i) => Math.abs(s.progress - drag[i].progress)))
  const every = drag.filter((s, i) => i % Math.max(1, Math.floor(drag.length / 12)) === 0).map((s) => s.progress)
  check('2 fresh pinch folds continuously, one commit', drag.length > 0 && jump < 0.1 && last(w).commits === 1 && last(w).phase === 'committed',
    { phases: phases(w), progress: every, largestStepPerFrame: +jump.toFixed(3), commits: last(w).commits })

  const gaps = drag.slice(1).map((s, i) => s.now - drag[i].now).sort((a, b) => a - b)
  const ms = drag.map((s) => s.ms).sort((a, b) => a - b)
  const fps = (drag.length - 1) * 1000 / (last(drag).now - drag[0].now)
  check('8 at least 30 fps while folding', fps >= 30,
    { fps: +fps.toFixed(1), frameMsP95: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1), frameMsMax: +last(gaps).toFixed(1), trackerMsMedian: ms[ms.length >> 1], trackerMsMax: last(ms), window: `${width}x${height}` })

  w = part('extra', 'carry')
  check('2 further pinches do not commit again', w.some((s) => s.closed) && w.every((s) => s.commits === 1), { pinches: w.filter((s, i) => s.closed && !w[i - 1]?.closed).length, commits: last(w).commits })

  w = part('carry', 'again')
  const pressed = (a, b) => clicks.filter((c) => c.t >= at[a] && c.t < at[b])
  check('4 a pinch carried onto a mode button does nothing', w.some((s) => s.closed) && w.every((s) => s.mode === 'screen') && !pressed('carry', 'again').length, { clicks: pressed('carry', 'again'), mode: last(w).mode })
  check('4 a fresh pinch on Try again presses it once', pressed('again', 'loss').length === 1 && last(part('again', 'loss')).phase === 'idle', { clicks: pressed('again', 'loss'), phase: last(part('again', 'loss')).phase })

  steady('9 pinching keeps the cursor on Try again', part('press', 'lift'), again, 28)

  w = part('gone', 'back').filter((s) => s.phase === 'paused')
  const frozen = w[0]?.progress
  // Footage and page clocks differ by a few frames, so judge the prompt on the frames without a hand.
  const prompts = [...new Set(w.filter((s) => !s.hands).map((s) => s.say))]
  const back = part('back', 'over')
  const drag2 = back.filter((s) => s.phase === 'dragging')
  check('3 losing the hand pauses and freezes', w.length > 30 && frozen > 0.3 && w.every((s) => s.progress === frozen && s.commits === 1) && last(w).t - w[0].t > 1.5 && prompts.join() === 'Bring your hand back.',
    { phases: phases(part('loss', 'back')), frozen, held: +(last(w)?.t - w[0]?.t).toFixed(2), commits: last(w)?.commits, prompts, framesWithoutHand: w.filter((s) => !s.hands).length })
  check('3 a fresh pinch resumes from there and can commit', Math.abs(drag2[0]?.progress - frozen) < 0.03 && Math.min(...drag2.map((s) => s.progress)) > frozen - 0.05 && last(back).commits === 2,
    { phases: phases(back), resumedAt: drag2[0]?.progress, lowest: Math.min(...drag2.map((s) => s.progress)), commits: last(back).commits })

  w = part('over', 'end')
  const c = pressed('over', 'end')
  check('4 releasing a drag over a button does not press it', c.length === 1 && last(w).commits === 3 && last(w).phase === 'committed', { clicks: c, note: 'the one click resets the fold first', phases: phases(w), commits: last(w).commits })
}

// ---- 5: real-paper mode, two hands and a drawn sheet ----
{
  const { paper, next, replay, screen, stop } = spot
  const W = (x, y) => ({ x: x * width, y: y * height })
  const h = hand('right')
  h.gone(LEAD).show(paper, 'open', 0.9).pinch(0.6).open(0.6).go(W(0.68, 0.55), 1).hold(4)
  const at = { fold: h.t }
  const l = hand('left', { t: 0 })
  l.gone(at.fold - 1).show(W(0.32, 0.55), 'open', 1)
  // Two rounds: hold both edges, carry one to the other, crease, turn the sheet, and brush across Next.
  for (let i = 0; i < 2; i++) {
    h.pinch(0.8).go(W(0.5, 0.45), 1.5).hold(0.5).open(0.4).pinch(0.4).go(W(0.55, 0.75), 0.8).open(0.4)
      .go(W(0.7, 0.4), 0.6).pinch(0.5).go(next, 0.8).go(W(0.68, 0.55), 0.8).open(0.6).go(next, 0.5).go(W(0.68, 0.55), 0.5)
    l.pinch(1.5).go(W(0.3, 0.45), 1.5).open(0.5).go(W(0.28, 0.7), 1).pinch(0.6).go(W(0.32, 0.55), 1).hold(1).open(2)
  }
  at.away = Math.max(h.t, l.t)
  if (l.t < at.away) l.hold(at.away - l.t)
  if (h.t < at.away) h.hold(at.away - h.t)
  const sheet = [{ t: 0, state: 'absent' }, { t: at.fold - 1, x: 0.5, y: 0.55, state: 'open' }, { t: at.fold + 4, x: 0.5, y: 0.5, state: 'open' }, { t: at.away - 4, x: 0.47, y: 0.55, state: 'open' }, { t: at.away, state: 'absent' }]
  l.gone(1)
  at.carry = h.t; h.pinch(0.5).go(next, 1).hold(2).go(W(0.68, 0.55), 1).open(0.6)
  at.press = h.t; h.go(next, 1).hold(0.9); at.shut = h.t; h.pinch(4); at.lift = h.t; h.open(1)
  at.replay = h.t; h.go(replay, 0.8).hold(0.9); at.shut2 = h.t; h.pinch(1); at.lift2 = h.t; h.open(0.8)
  at.tab = h.t; h.go(screen, 1.5).hold(0.9).pinch(0.8).open(0.8)
  at.stop = h.t; h.go(stop, 1.5).hold(0.6).pinch(0.8).open(0.6)
  at.end = h.t; h.gone(1)

  const { browser, page } = await open(footage('paper', { seconds: Math.ceil(h.t), hands: [h, l].map(({ side, keys }) => ({ side, keys })), paper: sheet }))
  await reach(page, at.fold + 6); await shot(page, '5-two-hands-folding')
  await reach(page, at.lift - 1); await shot(page, '6-next-confirmed')
  await reach(page, at.shut2 + 0.35); await shot(page, '8-pinch-on-replay')
  // The last pinch stops the camera, which also stops the footage clock.
  await page.waitForFunction((t) => document.body.dataset.camera === 'off' || document.getElementById('video').currentTime >= t, at.end + 0.3, { timeout: 120000 })
  const { log, clicks } = await page.evaluate(() => ({ log: window.log, clicks: window.clicks }))
  await browser.close()
  const pressed = (a, b) => clicks.filter((c) => c.t >= a && c.t < b)

  const switched = pressed(0, at.fold).filter((c) => c.byHand)
  check('5 a pinch on Fold with real paper switches mode', switched.length === 1 && last(between(log, 0, at.fold)).mode === 'paper', switched)
  let w = between(log, at.fold, at.away)
  check('5 folding with two hands presses nothing', at.away - at.fold >= 15 && w.some((s) => s.hands === 2) && w.every((s) => s.nexts === 0 && s.mode === 'paper') && !pressed(at.fold, at.away).length,
    { seconds: +(at.away - at.fold).toFixed(1), framesWithTwoHands: `${Math.round(100 * w.filter((s) => s.hands === 2).length / w.length)}%`, pinches: w.filter((s, i) => s.closed > (w[i - 1]?.closed ?? 0)).length, nexts: last(w).nexts, clicks: pressed(at.fold, at.away) })
  w = between(log, at.carry, at.press)
  check('4 a pinch carried onto Next does not press it', w.some((s) => s.closed) && last(w).nexts === 0, { nexts: last(w).nexts, clicks: pressed(at.carry, at.press) })
  w = between(log, at.press, at.replay)
  const first = w.find((s) => s.nexts)
  const lastClosed = w.findLast((s) => s.closed)
  check('5 a long deliberate pinch on Next counts once', last(w).nexts === 1 && pressed(at.press, at.replay).length === 1, { nexts: last(w).nexts, clicks: pressed(at.press, at.replay), stillHeldFor: +(lastClosed?.t - first?.t).toFixed(1), say: last(w).say })
  steady('9 pinching keeps the cursor on Next', between(log, at.shut, at.lift), next, 58)
  const only = (a, b, name) => { const c = pressed(a, b); return c.length === 1 && c[0].button === name && c[0].byHand }
  check('9 a pinch on Replay presses it once', only(at.replay, at.tab, 'replay'), pressed(at.replay, at.tab))
  steady('9 pinching keeps the cursor on Replay', between(log, at.shut2, at.lift2), replay, 28)
  check('9 a pinch on Fold on screen switches back once', only(at.tab, at.stop, 'screen'), pressed(at.tab, at.stop))
  check('9 a pinch on Stop camera stops it', only(at.stop, at.end, 'stop'), pressed(at.stop, at.end))
}

const away = requests.filter((r) => !/^(data|blob):/.test(r) && new URL(r).host !== new URL(origin).host)
check('7 no request left this origin', requests.length > 0 && !away.length, { requests: requests.length, offOrigin: away })
check('no page errors', !problems.length, [...new Set(problems)])

await server?.close()
console.log(`\n${results.filter(Boolean).length}/${results.length} passed (simulated camera input)`)
process.exit(results.every(Boolean) ? 0 : 1)
