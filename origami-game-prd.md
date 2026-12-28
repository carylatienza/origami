# Camera Origami | Product requirements

**Release 1 · One complete tutorial, from first pinch to saved shelf**

Build a lightweight browser game where a beginner learns to fold a recognizable object and keeps a digital copy made from the paper they chose. The first release should answer two questions. Can someone learn the fold with a real sheet of paper? Does making and shelving the same object on screen feel good enough to do twice?

**Scope decision.** Ship one tutorial. This handoff uses the **traditional paper boat** as the working first model. It uses an ordinary rectangular sheet and gives the team a way to test both simple creases and opening a three-dimensional pocket. The player can make the boat as many times as they like. Add another tutorial, such as the crane, only after the complete boat journey passes the release checks below.

**Agreed experience.** Three.js renders the paper. OpenCV participates in local camera tracking. Both play modes use the webcam. Players pinch to grab, release to fold, choose paper colors and patterns, learn from explicit demonstrations and arrows, celebrate with party poppers, and arrange their creations on a persistent shelf. The interaction is self-paced.

**Working implementation defaults.** Target a laptop with a built-in webcam first. Save on the current device. Start with shelf slots and a small set of paper presets. The agent may tune hit areas, animation timing, and tracking thresholds during playtesting.

## 1. First-time player journey

| Moment | What the player sees and does | What carries forward |
|---|---|---|
| Arrive | A finished paper boat sits beside **Make a boat**. The lesson card names the material for folding along, one rectangular sheet of ordinary printer paper. A returning player can also choose **Resume** or **My shelf**. | A new attempt begins only when the player chooses to start one. |
| Choose how to fold | **Fold on screen** lets the player move digital paper with one hand. **Fold along with real paper** demonstrates each step and waits for the player to finish it at their desk. | One mode for this attempt. Both use the same lesson and camera. |
| Enable the camera | Explain that the camera reads hand gestures on the device. The player activates **Enable camera** using a regular button. A small mirrored preview appears with a dot at the tracked fingertip. | Camera availability and hand presence are visible separately. |
| Try one pinch | A raised paper corner invites the player to point, pinch, move, and release. The dot becomes a closed ring while pinched. In real-paper mode, also show how to pinch **Next**. | The player sees a successful input before starting the lesson. |
| Pick paper | Choose front and reverse colors and a pattern. A turned-back corner previews both faces. **Use this paper** accepts the current selection, including the default. | The same paper appears in demonstrations, during folds, at completion, and on the shelf. |
| Learn the boat | Start with the flat sheet. Show one instruction, the current step number, the active layer, and the direction of movement. Let the player replay or go back. | Save each confirmed step. A player can leave and resume from a stable paper shape. |
| Finish | The final boat opens, bobs once, and two little paper party poppers toss confetti in the chosen colors. The boat remains visible at the center. | Create one finished digital boat for this attempt in either mode. |
| Place and return | Invite the player to pinch the boat, carry it to a highlighted shelf position, and release. They can rearrange it or select **Fold another**. | Returning to the shelf restores each boat's appearance, position, and orientation. |

## 2. Folding desk and gesture behavior

The paper takes the center of the screen. Keep the short instruction and step count above it, lesson controls within easy reach beside it, and the live webcam pane in a corner clear of the paper and controls. The mirrored preview helps the player recover tracking. The fold target, success feedback, and next action belong beside the paper so the player can keep looking at the lesson.

| Situation | Required behavior |
|---|---|
| Point | Moving the hand to the player's right moves the cursor to the right. A grabbable edge or corner lifts or gains an outline when within reach. Use generous hit areas around thin geometry. |
| Grab | A fresh thumb–index pinch over the highlighted handle captures the intended layer. Keep the grab attached as the hand moves beyond its initial hit area. |
| Fold | Hand travel drives the demonstrated motion continuously. Anchor the stationary part of the sheet. As the moving part approaches its destination, show alignment on the matching edges and gently settle it into place. |
| Release | A release inside the accepted alignment completes exactly one action. An early release returns the paper to the start of that action for another try. A closed hand carried onto the next target cannot activate it. |
| Open a pocket or separate two ends | Show both sides of the physical movement. For the on-screen action, give the player one handle and animate the supporting side in response. For the real-paper demonstration, show where both hands act and what shape to press flat. |
| Lose tracking | Freeze the in-progress fold. Keep the last confirmed step. Show **Bring your hand back**, then invite a fresh pinch to resume. Tracking loss must never count as a release. |
| Use a control | A new pinch beginning over a button selects it once. Pinching paper, releasing a drag over a button, or continuing to hold a pinch cannot also select that button. |

**Fold on screen.** The player performs the taught action. A valid release advances to the next instruction after a brief view of the result. **Watch this fold** plays the action from the current step's start and returns control at the same step. **Try again** resets the current action. **Back one step** restores the preceding step so it can be performed again.

**Fold along with real paper.** Play the demonstration, then hold the end view for comparison. The player folds at their own pace and pinches **Next** when ready. On the last step, label it **Finish boat**. Keep these controls outside the folding area. A physical fold, a pause, or hands leaving the frame never advances the lesson. **Replay** repeats the current demonstration and **Back one step** revisits the preceding one. Completion is player-confirmed. The camera reads gestures in both modes.

**Equivalent controls.** While the camera session is active, support mouse or touch press, drag, and release for the same actions. Buttons such as **Next** and **Replay** also accept a click or tap. The entire lesson and shelf must still work by gesture alone after the initial browser permission prompt.

## 3. Lesson content and boat storyboard

Each action needs a starting pose, a short instruction, a moving layer, a stationary reference, a motion path, and a visible end pose. Use a dashed line for a crease, a curved arrow for folding over, and diverging arrows for opening. For a turnover, visibly rotate the paper and show the reverse face. Keep left and right consistent with the player's view. Pair color with outlines and line styles so the instructions stay legible on patterned, light, and dark papers.

The storyboard below specifies the sequence to author. Split a row into successive on-screen cues wherever it contains two distinct hand movements. Give each cue its own replayable start and end. Build original diagrams and animations, then check every transition against a physical fold. Folding references for content review include [Origami.me’s traditional boat](https://origami.me/traditional-boat/) and the [illustrated boat activity from the Royal Navy & Royal Marines Charity](https://www.rnrmc.org.uk/sites/default/files/inline-files/Float%20Your%20Boat%20Booklet%20Make%20Your%20Own%20Origami%20Boat.pdf).

| Beat | What to teach | What the demonstration must make clear |
|---|---|---|
| 1. Make a guide | Set the rectangle upright. Bring its left long edge to its right long edge. Crease, then open it. | Show the reopen as a separate action. A vertical crease now marks the middle of the sheet. |
| 2. Halve the sheet | Bring the top short edge down to meet the bottom short edge. | The folded edge is at the top. Two loose edges face the player at the bottom. |
| 3. Shape the roof | Fold the upper left corner inward until its half of the top edge lies on the center guide. Repeat with the upper right corner. | Highlight the two corners in turn. A triangle sits above two narrow strips. |
| 4. Raise the brim | Lift only the front bottom strip and fold it against the triangle. Turn the piece over and raise the remaining strip. | Briefly separate the two layers before the first lift. Show the whole turnover and identify the newly exposed strip. |
| 5. Open the hat | Separate the front and back layers at the long bottom opening. Bring the left and right ends of the brim together and flatten the pocket into a diamond. | Move to an angle that shows the opening. Show the brim ends overlapping neatly on each face. End with the loose points at the bottom. |
| 6. Lift the points | Lift the front loose bottom point to the top of the diamond and crease. Turn it over and repeat with the remaining loose point. | Show a single layer moving on each face. Finish with a smaller triangle that opens at its base. |
| 7. Open the second pocket | Open the triangle from below and bring its base corners together. Press the new diamond flat. | Show the pocket from the side before flattening it. Outline the two loose outer points near the top afterward. |
| 8. Shape the boat | Ease the two outer points apart. Open the hull enough for the boat to stand. | Keep the middle ridge visible as the ends separate. End on the actual final shape before playing the celebration. |

The content is ready when a beginner can identify the layer to move, the direction to move it, and the shape to look for afterward at every beat. In particular, test both pocket openings with a real sheet. If a learner gets stuck, record the first ambiguous cue and revise it before adding models.

## 4. Paper, celebration, and shelf

**Paper picker.** Provide a plain starting sheet, selectable colors for each face, and a small pattern selection such as dots and stripes. Apply the pattern to the front face and show a live preview. The tutorial determines the rectangular sheet shape. In physical mode the selected paper styles the digital demonstration and keepsake. Ordinary unpatterned paper must still be easy to match by edge and layer.

**Completion.** Trigger the poppers once per finished attempt. Keep the center clear and let the confetti settle quickly. A reduced-motion setting can substitute two open paper cones with a few stationary confetti pieces. After the celebration, show **Place on shelf** and keep the boat available until the player acts. A reload at this point should restore the finished boat awaiting placement.

**Shelf.** Show a small set of visible positions in rows. Highlight empty destinations during a drag, preserve the old position after an invalid drop, and expose a **Turn** control when an item is selected. Make another row available as the shelf fills. Two completions with identical paper still produce two separate boats. Selecting a boat offers **Fold another**, which starts a fresh attempt with the paper picker available again.

## 5. Engineering handoff

- **Rendering.** Use Three.js for the sheet, folds, finished object, and shelf. Author the allowed movements for each lesson step. Simple folds rotate around a crease. Pocket openings and the final hull need authored intermediate shapes with visible layer separation. Both modes should render the same geometry and poses.
- **Vision.** Use OpenCV.js for a concrete part of the local vision pipeline, such as resizing and filtering camera frames for the hand tracker. The tracker must supply fingertip position, pinch state, and tracking confidence. Choose the landmark estimator during the first prototype. Verify bare-hand pinching on the target laptop before committing to a model or dependency. Smooth cursor jitter and use distinct grab and release thresholds.
- **Camera lifecycle.** Request access through a player action. Show a useful retry path if permission is denied, the camera is busy, or the feed disconnects. Pause the lesson until the player reconnects. Keep the feed visible through active play and shelf arrangement, and stop camera tracks when the player exits. Process frames locally and keep them out of saves and logs.
- **Lightweight delivery.** Load camera-processing code on entering the experience. Reuse one camera stream and process a reduced-resolution copy for tracking. Let rendering continue between tracking updates. As a provisional target, aim for at least 30 rendered frames per second during a fold on the team's reference laptop with tracking active. Record the device, browser, and measured result during handoff.
- **Lesson structure.** Keep the boat's ordered actions separate from gesture handling. Each action should identify its instruction, start/end pose, active layer and handle, cue path, demo motion, and completion condition. Reuse this list across modes so a correction to a fold reaches both. One authored lesson is enough to validate this structure.
- **Saved state.** Store attempt ID, lesson and version, mode, paper selection, current confirmed step, and completion/placement state locally. For a shelf item, keep its own ID, originating attempt, appearance, slot, and orientation. Commit completion once per attempt. Restoring a session or retrying a placement must neither lose a finished boat nor mint another.

## 6. Build order and release gate

1. **Prove the input.** On a real webcam, exercise grab, drag, release, early release, and hand loss on a single fold. Also test pointing at **Next** while holding physical paper.
2. **Connect the journey.** Carry one attempt from entry through picking paper, a fold, celebration, shelf placement, and reload. A shortened lesson is an internal integration milestone.
3. **Finish the boat.** Author and physically check the entire sequence in both modes. Test the prompts with a first-time folder and revise the first point of confusion.
4. **Release the single-tutorial experience.** Run the checks below. Schedule the crane or further tutorials only after this gate.

| Acceptance check | Passing result |
|---|---|
| First-time virtual player | Starting at the landing screen, a player can enable the camera, personalize paper, perform every boat step with one hand, celebrate, and place the boat without switching to a mouse after setup. |
| First-time physical-paper player | With a webcam and one rectangular sheet, a beginner produces a recognizable boat using only the lesson. They can pause to fold, compare shapes, replay, and explicitly confirm every step, including the last. They receive their digital boat. |
| Input errors | Early release resets only the active action. Hand loss during a drag freezes it. A sustained pinch over consecutive buttons triggers one action. Recovery requires no lesson restart. |
| Instructional fidelity | Both sides, rotations, moving layers, pocket interiors, and final hull can be identified at the relevant steps. Demonstrations return to the correct state. Going back and repeating a step reproduces the same pose. |
| Personalization | Select distinct faces and a pattern. Verify the appearance through a turnover, the finished model, and a shelf reload. Guidance remains readable with both bright and dark selections. |
| Completion and persistence | Refresh mid-lesson, after completion before placement, and after rearranging the shelf. Each returns to the appropriate stable state. Complete a second boat, rotate it, and move it independently of the first. |
| Camera and performance | Both modes show the mirrored pane. Permission recovery works, processing stays on-device, exiting releases the camera, and measured performance supports continuous manipulation. |

**Definition of done.** Hand over a playable browser build containing one full boat tutorial, its two camera-based modes, and the complete paper-to-shelf journey. Include the tested browser and laptop, results of the acceptance checks, and any remaining input or instructional limitations. The first release succeeds when someone can learn the boat, keep it, and come back to make another.
