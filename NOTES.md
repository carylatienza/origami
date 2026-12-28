# Camera Origami — project notes

**Current goal:** Ship one traditional boat tutorial. A beginner can fold a boat on screen or follow along with a rectangular sheet of paper, then place their personalized digital boat on a shelf and find it there on their next visit. Both modes use the webcam. The crane comes after the boat passes its release checks.

**Last verified milestone (2026-12-28, SIMULATED camera only):** The one-fold prototype works from camera feed to committed fold with nothing stubbed. Rendered hand footage goes through Chrome's fake camera, OpenCV.js, MediaPipe, and the gesture logic. `npm run verify` passes 19 of 19 checks, on the dev server and on the production build. The user then ran the prototype by hand on a real webcam with a real sheet and reported that all steps passed, with one known issue below.

**Submitted (2026-12-28):** This milestone is in a PR from `one-fold-prototype`, with the known issue below unfixed.

**Known issue (real webcam, open):** Buttons are hard to press by pinching. The cursor follows the index fingertip, which drops during a pinch and slides off the button. The pinched cursor is also a hollow yellow ring that is hard to see on the yellow **Next** button. Measurements are under [Real-webcam run](#real-webcam-run).

**What simulation proves:** The simulated 3D hand is too easy. It is clean and evenly lit, opens its fingers wide, and its fingertip does not move realistically when pinching. `npm run verify` is a regression check, not evidence that the controls work for real hands. Real-webcam results decide acceptance.

**Next action:** Fix the cursor anchoring, ring contrast, and pinch thresholds. Make the simulated hand match the measured behavior. Then retest live.

## Build checklist

### 1. Prove the controls

- [ ] Request camera access from a button. Show a small mirrored pane, fingertip cursor, and distinct open/pinched states. Check the one-fold demo on a real webcam.
  - One fold passes in simulation and, user-reported, on a real webcam. Open because the pinched cursor slides off its target and is hard to see on **Next**.
- [ ] Release early and retry. Lose tracking mid-drag, then reacquire with a fresh pinch. Hold a pinch across two targets. Verify recovery and exactly one action per intentional gesture.
  - Release, loss, and carried pinches pass in simulation and, user-reported, on a real webcam. Open because 6 registered pinches in the guided webcam run pressed no button in on-screen mode.
- [x] Hold a real sheet and pinch **Next**. Confirm hands moving over the sheet cannot advance the lesson accidentally.
  - Passed in simulation with a drawn sheet, and on a real webcam with a real sheet (user-reported, 2026-12-28). About 3 min of folding left the count at 0, then a pinch on **Next** made it exactly 1.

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
- **Pinch:** Thumb-to-index distance divided by palm size. Grab below 0.30, release above 0.45, two samples to change state (`src/gesture.js`).
- **Next in real-paper mode:** Hover open for 300 ms, then pinch and hold for 150 ms.
- **Candidate reference laptop:** The Acer below. Not confirmed by the user.

### Evidence for section 1

Acer Nitro AN515-58, Core i5-12500H, 24 GB, on mains power. Chrome 159.0.8154.113, headed, rendering on Intel Iris Xe (an RTX 3050 is present but Chrome did not use it). Windows 11. 2026-12-28.

| Check | SIMULATED camera (`npm run verify`) | REAL WEBCAM |
|---|---|---|
| Cursor direction and pinch ring | Ring and dot visible in the screenshots | Pass, user-reported, but see the known issue: the circle disappears when pinching |
| Corner, crease, and arrow visible | Pass | Not reported |
| Fresh pinch, continuous fold, one commit | Pass. Largest jump per frame 0.024 of the fold. Two more pinches left the count at 1 | Pass, user-reported. One fold commits once |
| Early release | Pass. Peak 0.497, back to 0, no commit | Pass, user-reported |
| Hand lost mid-drag, then resumed | Pass. Frozen at 0.497 for 1.75 s, resumed there, then committed | Pass, user-reported |
| Hand enters pinched, or carries a pinch onto a button | Pass. No grab, no click | Pass, user-reported for a closed pinch carried over the corner and **Try again** |
| Pinch on **Next** | Pass. Count 1 through 3.7 s more of holding | Pass, user-reported. Exactly 1 while holding the sheet |
| Two hands folding a sheet | Pass. 18.2 s, 8 pinches, count 0, no clicks. The sheet is a flat drawing behind the hands | Pass, user-reported. About 3 min with a real sheet, count 0 |
| Mouse fold | Pass, scripted mouse. One commit | Not run |
| Privacy | Pass. No page request left the origin. Stop camera ended the track | Not run |
| Rendered fps while folding (target 30) | 76 at 1280x720 (dev), 62 to 63 at 1536x730 (build). Slowest frame 35 ms | 38 to 74 during the guided run. Needs a clean re-measure |
| Tracker time per camera frame | Median 23 to 24 ms, maximum 37 ms | Median about 40 to 47 ms. Needs a clean re-measure |

#### Real-webcam run

Passes marked user-reported come from the user, who ran the dev server by hand on 2026-12-28: "all steps passed ... however, its hard to click the buttons since when i pinch, the circle goes away." Mouse, network privacy, and the camera light were not reported.

A guided run followed on the same day with the user's approval. It used an ACER HD User Facing camera at 640x480, one user, for about 1 minute. It recorded numbers only and saved no frames.

- A hand was detected in all 858 processed frames, so detection loss is not the cause.
- In on-screen mode, 6 pinches registered and 0 buttons were pressed. On **Try again**, the fingertip dropped from about y 460 to 510 during the pinch, off the button.
- Real pointing hands often read a pinch ratio of about 0.4 to 0.65, against 1.21 or more for the simulated hand. With `RELEASE` at 0.45, the state often stays closed after the hand opens.
- In real-paper mode, deliberate pinches pressed **Next** 4 times. **Replay** was not exercised.
- Simulated checks were running at the same time and may have inflated the tracker time.

Before submission, `npm run verify` ran four times on unchanged source: 17, 15, 19, then 19 of 19. Different checks failed in the first two runs. The live webcam session was under way on the same laptop around then and is the suspected cause, not a confirmed one. Run it with nothing else using the screen.

Screenshots of simulated input: [cues](docs/screenshots/1-cues.png), [mid-drag](docs/screenshots/2-mid-drag.png), [committed](docs/screenshots/3-committed.png), [paused](docs/screenshots/4-paused-hand-lost.png), [two hands](docs/screenshots/5-two-hands-folding.png), [Next confirmed](docs/screenshots/6-next-confirmed.png).

The simulation uses one clean 3D hand model, even light, and a plain background. It does not cover real skin and lighting, motion blur, fingers hidden behind paper, or paper bending.

### Hardware checks

Run `npm run dev` and open the printed address in Chrome. Record pass or fail and what you saw in the table above.

1. Select **Enable camera** and allow it. Within about 20 s a mirrored preview appears. Move your hand right and the dot moves right.
2. Hold your hand open, then pinch. The dot becomes a yellow ring, and returns to a dot when you open.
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
