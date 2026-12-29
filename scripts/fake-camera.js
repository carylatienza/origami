// Renders simulated webcam footage for Chrome's --use-file-for-fake-video-capture.
//   node scripts/fake-camera.js test/fixtures/one-fold.json test/fixtures/one-fold.mjpeg
// Scenario JSON: { seconds, hands: [{ side: 'right'|'left', keys }], paper?: keys }
//   keys: [{ t, x, y, state: 'open'|'pinched'|'absent' }], t in seconds, sorted.
//   x, y = where the open index fingertip points in the player's mirrored view, 0..1 (the paper's centre, for paper).
//   Pinching curls the fingertip down from there while the palm stays put, as a real hand does.
//   Position eases from key to key. A state starts at its key, and fingers take 0.15 s to close or open.
// Chrome plays the file at 30 fps from the first getUserMedia call, and loops it.
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const [scenarioPath, outPath] = process.argv.slice(2)
if (!outPath) throw new Error('usage: node scripts/fake-camera.js <scenario.json> <out.mjpeg>')
const scenario = { width: 640, height: 480, ...JSON.parse(readFileSync(scenarioPath, 'utf8')) }

const server = await createServer({ configFile: false, cacheDir: `${tmpdir()}/origami-fake-camera`, server: { port: 5199 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  await page.goto(`${server.resolvedUrls.local[0]}scripts/fake-camera.html`)
  await page.waitForFunction(() => window.ready)
  await page.evaluate((s) => window.setup(s), scenario)
  const frames = []
  for (let i = 0; i < scenario.seconds * 30; i++) {
    frames.push(Buffer.from(await page.evaluate((t) => window.frame(t), i / 30), 'base64'))
  }
  writeFileSync(outPath, Buffer.concat(frames))
  console.log(`${outPath}: ${frames.length} frames`)
} finally {
  await browser.close()
  await server.close()
}
