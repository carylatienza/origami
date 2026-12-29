// Vendors OpenCV.js, the MediaPipe wasm runtime and the hand model into public/ so the app loads nothing cross-origin.
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
const MODEL_SHA256 = 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'

const root = fileURLToPath(new URL('..', import.meta.url))
const pkg = `${root}node_modules/@mediapipe/tasks-vision`
const out = `${root}public/vision`
mkdirSync(out, { recursive: true })

// MediaPipe 1.x reports usage metrics to Google and has no off switch. 0.10.35 does not.
if (readFileSync(`${pkg}/vision_bundle.mjs`, 'utf8').includes('odml.pa.googleapis.com')) {
  throw new Error('This @mediapipe/tasks-vision version sends telemetry. Pin 0.10.35.')
}
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) copyFileSync(`${pkg}/wasm/${f}`, `${out}/${f}`)
copyFileSync(`${root}node_modules/@techstark/opencv-js/dist/opencv.js`, `${out}/opencv.js`)

const sha = (buf) => createHash('sha256').update(buf).digest('hex')
const model = `${out}/hand_landmarker.task`
if (!existsSync(model) || sha(readFileSync(model)) !== MODEL_SHA256) {
  const res = await fetch(MODEL_URL)
  if (!res.ok) throw new Error(`Hand model download failed: HTTP ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (sha(buf) !== MODEL_SHA256) throw new Error('Hand model checksum mismatch')
  writeFileSync(model, buf)
}
