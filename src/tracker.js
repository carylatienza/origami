// Webcam frame -> OpenCV.js downscale + blur -> MediaPipe hand landmarks -> mirrored, smoothed hands with stable ids.
// Frames stay in memory on this device.

// ponytail: 320 px is as accurate as 640 at arm's length and far cheaper. Raise it if distant hands get lost.
const WORK_WIDTH = 320
const LOST_MS = 250 // a hand missing longer than this comes back with a new id
const STALL_MS = 600 // same, when the page stalled and no frame showed the hand missing

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

// One Euro filter: heavy smoothing at rest, light smoothing in motion. Units are frame widths and seconds.
const MIN_CUTOFF = 1.5
const BETA = 15
const SPEED_CUTOFF = 4
const alpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt))
function smooth(prev, raw, dt) {
  const s = alpha(SPEED_CUTOFF, dt)
  const vx = prev.vx + s * ((raw.x - prev.rx) / dt - prev.vx)
  const vy = prev.vy + s * ((raw.y - prev.ry) / dt - prev.vy)
  const a = alpha(MIN_CUTOFF + BETA * Math.hypot(vx, vy), dt)
  return { x: prev.x + a * (raw.x - prev.x), y: prev.y + a * (raw.y - prev.y), vx, vy, rx: raw.x, ry: raw.y }
}
const start = (p) => ({ ...p, vx: 0, vy: 0, rx: p.x, ry: p.y })

// Matches detections { palm, size, side, pinch, confidence, thumb, index, knuckle } to hands already being followed.
// When it is unclear which hand is which, both get new ids: a dropped grab is recoverable, a swapped one is not.
export function createIdentity() {
  let tracks = []
  let nextId = 1

  return function update(dets, now) {
    tracks = tracks.filter((t) => now - t.seen <= (t.missed ? LOST_MS : STALL_MS))
    // The model sometimes reports one hand twice.
    dets = dets.filter((d, i) => !dets.slice(0, i).some((e) => dist(d.palm, e.palm) < 0.4 * e.size))
    const crowded = tracks.length > 1 || dets.length > 1

    const cost = (t, d) => {
      const gap = now - t.seen
      const moved = dist(t.palm, d.palm)
      if (moved > Math.min(0.3, 0.12 + gap * 0.002)) return Infinity
      // Handedness can flicker, so only trust it when another hand could be the explanation.
      if ((crowded || t.missed) && t.side !== d.side) return Infinity
      return moved
    }
    const clear = (t, d) => {
      const c = cost(t, d)
      return c < Infinity
        && tracks.every((o) => o === t || cost(o, d) > c + 0.05)
        && dets.every((o) => o === d || cost(t, o) > c + 0.05)
    }

    const next = dets.map((d) => {
      const t = tracks.find((t) => clear(t, d))
      const dt = t && Math.max(0.001, (now - t.seen) / 1000)
      return {
        id: t ? t.id : nextId++,
        side: d.side,
        palm: d.palm,
        seen: now,
        thumb: t ? smooth(t.thumb, d.thumb, dt) : start(d.thumb),
        index: t ? smooth(t.index, d.index, dt) : start(d.index),
        knuckle: t ? smooth(t.knuckle, d.knuckle, dt) : start(d.knuckle),
      }
    })
    // Remember briefly missing hands, except any an unclear detection may have been.
    const kept = tracks.filter((t) => !next.some((n) => n.id === t.id) && !dets.some((d) => cost(t, d) < Infinity))
    for (const t of kept) t.missed = true
    tracks = [...next, ...kept]

    return next.map((n, i) => ({
      id: n.id,
      x: n.index.x,
      y: n.index.y,
      pinch: dets[i].pinch,
      confidence: dets[i].confidence,
      thumb: { x: n.thumb.x, y: n.thumb.y },
      index: { x: n.index.x, y: n.index.y },
      knuckle: { x: n.knuckle.x, y: n.knuckle.y }, // base of the index finger: stays put in a pinch
    }))
  }
}

// A plain script tag: bundling this 13 MB file breaks its promise export. It sets window.cv to a promise.
let opencv
const loadOpenCV = (url) => opencv ??= new Promise((resolve, reject) => {
  const script = Object.assign(document.createElement('script'), { src: url, charset: 'utf-8' })
  script.onload = () => resolve(window.cv)
  script.onerror = () => { opencv = undefined; reject(new Error('OpenCV.js failed to load')) }
  document.head.append(script)
})

export async function createTracker() {
  const base = `${import.meta.env.BASE_URL}vision`
  const [cv, { FilesetResolver, HandLandmarker }] = await Promise.all([
    loadOpenCV(`${base}/opencv.js`),
    import('@mediapipe/tasks-vision'),
  ])
  const files = await FilesetResolver.forVisionTasks(base)

  let lastTs = 0
  const open = async (delegate) => {
    const lm = await HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: `${base}/hand_landmarker.task`, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
    })
    // Run once now: GPU problems surface on first use, and this hides the slow first inference.
    lm.detectForVideo(new ImageData(WORK_WIDTH, WORK_WIDTH * 0.75), ++lastTs)
    return lm
  }
  const landmarker = await open('GPU').catch(() => open('CPU'))

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const identify = createIdentity()
  let src, small, size, output
  let lastFrame = -1

  const free = () => { src?.delete(); small?.delete(); src = small = undefined }

  function detect(video, now) {
    const { videoWidth: w, videoHeight: h } = video
    // currentTime moves between camera frames, so count frames instead.
    const frame = video.getVideoPlaybackQuality().totalVideoFrames
    if (!w || video.readyState < 2 || frame === lastFrame) return null
    lastFrame = frame
    const t0 = performance.now()

    if (!src || canvas.width !== w || canvas.height !== h) {
      free()
      canvas.width = w
      canvas.height = h
      const scale = Math.min(1, WORK_WIDTH / w)
      size = new cv.Size(Math.round(w * scale), Math.round(h * scale))
      src = new cv.Mat(h, w, cv.CV_8UC4)
      small = new cv.Mat(size.height, size.width, cv.CV_8UC4)
      output = new ImageData(size.width, size.height)
    }
    ctx.drawImage(video, 0, 0)
    src.data.set(ctx.getImageData(0, 0, w, h).data)
    cv.resize(src, small, size, 0, 0, cv.INTER_AREA)
    cv.GaussianBlur(small, small, new cv.Size(3, 3), 0) // sensor noise otherwise jitters the pinch ratio
    output.data.set(small.data)

    lastTs = Math.max(lastTs + 1, now)
    const { landmarks, handedness } = landmarker.detectForVideo(output, lastTs)

    const aspect = h / w
    const span = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * aspect)
    const mirror = (p) => ({ x: 1 - p.x, y: p.y })
    const hands = identify(landmarks.map((p, i) => ({
      palm: mirror(p[9]),
      size: span(p[0], p[9]),
      side: handedness[i][0].categoryName,
      confidence: handedness[i][0].score, // the only per-hand score the model returns
      pinch: span(p[4], p[8]) / Math.max(1e-6, span(p[0], p[9])),
      thumb: mirror(p[4]),
      index: mirror(p[8]),
      knuckle: mirror(p[5]),
    })), lastTs)
    return { hands, ms: performance.now() - t0 }
  }

  return { detect, close() { landmarker.close(); free() } }
}
