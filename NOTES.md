# Camera Origami — project notes

**Current goal:** Ship one traditional boat tutorial. A beginner can fold a boat on screen or follow along with a rectangular sheet of paper, then place their personalized digital boat on a shelf and find it there on their next visit. Both modes use the webcam. The crane comes after the boat passes its release checks.

**Last verified milestone (2026-12-29):** The one-fold prototype works from camera feed to committed fold with nothing stubbed. A fix for pinching buttons passes every control check in `npm run verify` with a SIMULATED camera, but the frame-rate check is FAILING: the latest run is 24 of 25. In a guided real-webcam test, all 11 pinches that began on a button pressed it, though 2 of those may not have been intended, and 2 folds were committed by hand. No real sheet of paper has been tested.

**Submitted:** [PR #1](https://github.com/carylatienza/origami/pull/1) from `one-fold-prototype`, with the button fix as a follow-up commit. Section 1 stays open.

**Fixed: pinches missed their button.** The cursor followed the index fingertip, which drops during a pinch, so it slid off the button. The pinched ring was hard to see on the yellow **Next** button, and the release threshold kept a reopened hand closed. Now the cursor is held to the knuckle during a pinch, the ring is white with a dark center, and `RELEASE` is 0.40. With the harder simulated hand, the old code scored 12 of 25. The fixed code's best run scored 25 of 25, and later runs fail only the frame-rate check. Real-webcam results are under [Guided test 2](#guided-test-2-after-the-fix).

**Open issue: below 30 fps when the laptop is slow.** The frame-rate check failed in 3 of 4 runs of the fixed code on 2026-12-29, at about 20 fps. The first commit was also slow in the same session, at 12.2 fps, so this fix does not appear to have introduced the slowdown. That is one comparison, not a benchmark. The root cause is not established. It may also explain the drop to about 10 fps in the dim-light step of guided test 2. Details are under [Simulated runs](#simulated-runs).

**Correction: real paper is not verified.** An earlier version of these notes recorded a pass with a real sheet, based on the user's "all steps passed". The user has since said they have no paper, so that pass is withdrawn.

**What simulation proves:** `npm run verify` is a regression check, not evidence that the controls work for real hands. The simulated hand now copies the measured pointing pose and fingertip drop, but it is still clean and evenly lit. Real-webcam results decide acceptance.

**Next action:** Finish these on a real webcam, then close section 1 and start section 2.

1. Ask the user whether the new ring is easy to see (hardware step 2).
2. Recheck early release, hand loss and resume, and carried pinches on the fixed code (steps 5 to 7). Press **Try again** several more times.
3. Test with a real sheet once paper is available (steps 8 and 9).
4. Profile the slowdown, then meet 30 fps when the laptop is slow. Candidates are moving hand tracking to a worker and lowering render cost. Then repeat the dim-light step.

## Build checklist

### 1. Prove the controls

- [ ] Request camera access from a button. Show a small mirrored pane, fingertip cursor, and distinct open/pinched states. Check the one-fold demo on a real webcam.
  - Two folds were committed by hand in guided test 2. Open until the user confirms that the new ring is easy to see.
- [ ] Release early and retry. Lose tracking mid-drag, then reacquire with a fresh pinch. Hold a pinch across two targets. Verify recovery and exactly one action per intentional gesture.
  - Passes in simulation. The user reported passes on a real webcam before the fix. Open until rechecked with a real hand on the fixed code.
- [ ] Hold a real sheet and pinch **Next**. Confirm hands moving over the sheet cannot advance the lesson accidentally.
  - Passes in simulation with a drawn sheet. The reported real-sheet pass is withdrawn because the user has no paper. Open until hardware steps 8 and 9 pass with a real sheet.

### 2. Connect entry to shelf with one fold

- [ ] Enter via **Make a boat**, select a mode, complete camera practice, and pick front and reverse colors and a pattern. Preview both faces.
- [ ] Carry each mode through a shortened lesson. In **Fold on screen**, advance on a valid release. In **Fold along with real paper**, hold the demonstration’s final pose until the player selects **Next** or **Finish boat**.
- [ ] Finish once, show paper-colored party poppers, and grant one digital boat. Pinch it, drop it into an empty shelf slot, and reload to see it again. This proves the internal prototype journey.

### 3. Teach the complete boat

- [ ] Author the eight PRD beats from the center guide through both pocket openings to the final hull. Break turns, unfolds, and layer changes into individual replayable actions. Check each transition with a real sheet.
- [ ] Use shared poses in both modes. Show the active layer, crease or opening, movement arrows, and resulting shape. Verify visible turnovers and readable cues on bright, dark, and patterned paper.
- [ ] Verify **Watch this fold**, **Try again**, and **Back one step** in virtual play, and **Replay**, **Back one step**, and explicit confirmation in real-paper play. Save the last confirmed step for **Resume**.
- [ ] Finish the shelf controls. Move and turn a boat, recover from an invalid drop, and make a second boat with identical paper. Both boats must remain independently selectable after reload.

### 4. Verify the release

- [ ] Complete the full virtual journey on a real webcam with one hand and gesture controls after setup. Exercise the equivalent mouse or touch actions separately.
- [ ] Observe a first-time folder produce a recognizable physical boat using the lesson alone. Record the first confusing cue, revise it, and recheck the affected step.
- [ ] Refresh mid-lesson, after completion before placement, and after shelf rearrangement. Verify the confirmed step, exactly one keepsake per attempt, and saved paper, slot, and orientation.
- [ ] Check denied permission, a busy camera, disconnect, retry, and camera shutdown on exit. Verify local frame processing and that saves and logs contain no frames.
- [ ] Record measured frame rate with tracking active, plus device and browser. Compare with the PRD’s provisional 30 FPS target. Record real-webcam and simulated checks separately and run the remaining [PRD release checks](origami-game-prd.md#6-build-order-and-release-gate) before accepting the tutorial.

## Decisions and evidence

The PRD’s [engineering handoff](origami-game-prd.md#5-engineering-handoff) defines rendering, camera, privacy, performance, and save requirements. The [agent workflow](CLAUDE.md) defines delegation, verification, milestone updates, and PR evidence.

For each completed milestone, record the result, the check or evidence, and the next action here. Keep blocked checks open with the steps needed to verify them.

### Decisions

- **Landmark estimator:** MediaPipe Hand Landmarker through `@mediapipe/tasks-vision`, pinned at exactly 0.10.35. The vision work found that 1.5.0 sends usage metrics to Google. `scripts/setup-assets.js` fails the install if a version with that endpoint appears. Provisional until the hardware checks pass.
- **OpenCV.js:** Shrinks each frame to 320 px wide (`INTER_AREA`) and applies a 3x3 Gaussian blur before the landmark model.
- **Pinch:** Thumb-to-index distance divided by palm size. Grab below 0.30, release above 0.40, two samples to change state. The cursor follows the fingertip while pointing and is held to the knuckle during a pinch (`src/gesture.js`).
- **Next in real-paper mode:** Hover open for 300 ms, then pinch and hold for 150 ms.
- **Candidate reference laptop:** The Acer below. Not confirmed by the user.

### Evidence for section 1

Acer Nitro AN515-58, Core i5-12500H, 24 GB, on mains power. Chrome 159.0.8154.113, headed, rendering on Intel Iris Xe (an RTX 3050 is present but Chrome did not use it). Windows 11. 2026-12-28.

| Check | SIMULATED camera (`npm run verify`) | REAL WEBCAM |
|---|---|---|
| Cursor direction and pinch ring | Pass. The cursor stays within 11 px of the button center through a pinch | Direction: user-reported pass before the fix. New ring: awaiting the user's confirmation |
| Corner, crease, and arrow visible | Pass | Not reported |
| Fresh pinch, continuous fold, one commit | Pass. Largest jump per frame 0.021 of the fold. Two more pinches left the count at 1 | 2 folds committed by hand on the fixed code. One commit per fold: user-reported before the fix |
| Early release | Pass. Peak 0.491, back to 0, no commit | User-reported pass before the fix. Not rechecked since |
| Hand lost mid-drag, then resumed | Pass. Frozen at 0.491 for 1.73 s, resumed there, then committed | User-reported pass before the fix. Not rechecked since |
| Hand enters pinched, or carries a pinch onto a button | Pass. No grab, no click | User-reported pass before the fix. Not rechecked since |
| Pinch on **Next** | Pass. Count 1 through 3.7 s more of holding | 8 pinches that began on **Next** pressed it, on the fixed code, without a sheet. 2 of them may not have been intended |
| Pinch on other buttons | Pass. **Try again**, **Replay**, **Fold on screen**, and **Stop camera** each pressed once | **Try again** 1 of 1, a small sample. **Replay** 2 of 2. Others not reported |
| Two hands folding a sheet | Pass. 18.2 s, 8 pinches, count 0, no clicks. The sheet is a flat drawing behind the hands | Not verified, reported pass withdrawn: no paper available |
| Mouse fold | Pass, scripted mouse. One commit | Not run as a check |
| Privacy | Pass. No page request left the origin. Stop camera ended the track | Not run |
| Rendered fps while folding (target 30) | **FAIL.** 19.7 at 1280x720 (dev) in the latest run. Four runs gave 80.7, 20, 21.4, and 19.7 | Normal light: median about 38 to 45, about 30 at the low end. Dim light: about 10, below target |
| Tracker time per camera frame | Median 48.7 ms in the latest run, 22.1 ms in the fastest | Normal light: median 28 to 29 ms, about 30 results per second. Dim light: about 80 to 100 ms |

#### Before the fix (2026-12-28)

Passes marked user-reported come from the user, who ran the dev server by hand: "all steps passed ... however, its hard to click the buttons since when i pinch, the circle goes away." Mouse, network privacy, and the camera light were not reported. The user later said they have no paper, so the real-sheet steps in that report do not count.

A guided run followed on the same day with the user's approval. It used an ACER HD User Facing camera at 640x480, one user, for about 1 minute. It recorded numbers only and saved no frames.

- A hand was detected in all 858 processed frames, so detection loss is not the cause.
- In on-screen mode, 6 pinches registered and 0 buttons were pressed. On **Try again**, the fingertip dropped from about y 460 to 510 during the pinch, off the button.
- Real pointing hands often read a pinch ratio of about 0.4 to 0.65, against 1.21 or more for the simulated hand. With `RELEASE` at 0.45, the state often stays closed after the hand opens.
- In real-paper mode, deliberate pinches pressed **Next** 4 times. **Replay** was not exercised.
- Simulated checks were running at the same time and may have inflated the tracker time.

#### Guided test 2, after the fix

2026-12-29, same camera at 640x480, 1920x945 window, one user, numbers only. It ran the fixed code before it was committed.

- **Buttons:** all 11 pinches that began on a button pressed it: **Try again** 1, **Next** 8, **Replay** 2. Two of the **Next** presses may not have been intended (see real paper below), so 9 were in the button sections. Before the fix, **Try again** was 0 of 6. One press is a small sample for **Try again**.
- **Folds:** 2 committed by hand. The test's fold section was invalid because the sheet was already folded, so its 8 pinches rightly did nothing.
- **Normal light:** about 30 tracking results per second, tracker median 28 to 29 ms, rendering median about 38 to 45 fps and about 30 at the low end.
- **Real paper:** not tested. The user has no paper and used the mouse during that section. Two **Next** presses came from a hand pinching directly over **Next** around the time the banner said not to press. Whether they were intended is unknown, so this is neither a pass nor a misfire. Both are among the 8 **Next** presses above.
- **Dim light:** not a valid button test, because the hand rested below the window and never pinched a button. Rendering fell to about 10 fps and tracker time rose to about 80 to 100 ms from around when the lights-down step began.

#### Simulated runs

For the first commit, `npm run verify` ran four times on unchanged source: 17, 15, 19, then 19 of 19. Different checks failed in the first two runs. The live webcam session was under way on the same laptop around then and is the suspected cause, not a confirmed one. Run it with nothing else using the screen.

With the fix, four runs on the same code on 2026-12-29 gave 25, 24, 24, then 24 of 25. The only check that failed was the frame rate:

| Run | Result | Fps while folding | Tracker median |
|---|---|---|---|
| 1 | 25 of 25 | 80.7 | 22.1 ms |
| 2 | 24 of 25 | 20 | 46.2 ms |
| 3, while sampling CPU load | 24 of 25 | 21.4 | 43.9 ms |
| 4, laptop fairly quiet (about 18% CPU) | 24 of 25 | 19.7 | 48.7 ms |

In the same session as run 4, a clean clone of the first commit (`32534d7`) scored 17 of 19 on its own checks, at 12.2 fps with a tracker median of 79.2 ms. One failure was the frame rate. The name of the other was not captured. The laptop was on mains power in run 3 and in the later session. The CPU clock often fell to 40 to 60% of nominal in run 3, and CPU performance was about 72 to 79% in the later session. Screenshots 2 to 8 come from run 4.

Screenshots of simulated input: [cues](docs/screenshots/1-cues.png), [mid-drag](docs/screenshots/2-mid-drag.png), [committed](docs/screenshots/3-committed.png), [paused](docs/screenshots/4-paused-hand-lost.png), [two hands](docs/screenshots/5-two-hands-folding.png), [Next confirmed](docs/screenshots/6-next-confirmed.png), [pinch on Try again](docs/screenshots/7-pinch-on-try-again.png), [pinch on Replay](docs/screenshots/8-pinch-on-replay.png).

The simulation uses one clean 3D hand model, even light, and a plain background. It does not cover real skin and lighting, motion blur, fingers hidden behind paper, or paper bending.

### Hardware checks

Run `npm run dev` and open the printed address in Chrome. Record pass or fail and what you saw in the table above.

1. Select **Enable camera** and allow it. Within about 20 s a mirrored preview appears. Move your hand right and the dot moves right.
2. Hold your hand open, then pinch. The dot becomes a white ring with a dark center, stays on what you pointed at, and returns to a dot when you open.
3. Pinch the glowing corner, carry it to the right edge, and let go when the edges turn green. **Folds made** goes up by exactly 1.
4. During a fold, run `document.body.dataset` in the DevTools console. Note `fps` (30 or more) and `trackerMs`.
5. Select **Try again**. Pinch the corner and let go halfway. The paper returns to the start and the count does not change.
6. Drag halfway and move your hand out of view. The paper freezes and shows **Bring your hand back**. Return with an open hand, pinch the corner where it stopped, and finish. The count goes up by 1.
7. Pinch in empty space, carry the closed pinch over the corner and then **Try again**. Nothing happens.
8. Select **Fold with real paper**. Fold and crease a real sheet for three minutes in view of the camera. **Steps confirmed** stays 0 and the mode does not change.
9. Holding the sheet in one hand, point at **Next** until its bar fills partway, then pinch and hold for 3 s. **Steps confirmed** becomes exactly 1.
10. Select **Stop camera**. The camera light goes off.

If a step fails, tune and repeat it:

- Ring does not appear when pinched: raise `GRAB` in `src/gesture.js`. Ring stays when open: lower `RELEASE`, keeping it above `GRAB`.
- **Next** fires while folding: raise `DWELL_MS` or `HOLD_MS` in `src/gesture.js`, and match the bar times in `src/style.css`.
- Corner or buttons hard to reach, or the hand leaves the frame: adjust `REGION` in `src/main.js`, and copy it to `scripts/verify.js`.
- After any change run `npm test` and `npm run verify`.
