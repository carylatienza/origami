# Project workflow

Use this workflow when working on the origami game. The product requirements live in `origami-game-prd.md`. Release one covers the whole player journey with one tutorial, from choosing paper to returning to a saved shelf. Use the PRD's release checks before adding another tutorial.

## 1. Read the handoff and choose an outcome

At the start of every task, and whenever you resume work, read the repository's `NOTES.md`. Check its current context, task checklist, last verified milestone, and next action against the relevant PRD section and the actual project state. If the notes file is missing, initialize it with the current goal, a short checklist, and the next action. Mark work complete only when you can identify the evidence.

Match the work to the request. If the user asks for brainstorming, a review, or a proposed workflow, deliver that first. During implementation, follow the latest agreed scope. If `NOTES.md` and the PRD disagree, consult the latest user decision. Ask one focused question if the conflict remains unresolved and would change what gets built.

Choose the smallest outcome that advances the user's request. Write down how you will check it through the normal player or developer workflow. For example, a successful first fold means a player can grab the highlighted corner, guide it into alignment, and release to advance exactly one step.

## 2. Delegate specific tasks

The lead agent's role is limited to oversight and orchestration. It defines the outcome and acceptance criteria, assigns and sequences work, resolves scope questions, evaluates the evidence, and communicates progress and decisions to the user. Always deploy subagents for hands-on work, including investigation, implementation, integration edits, test execution, screenshots, and documentation. For a small task, give one subagent the complete bounded assignment.

Keep context focused on each assignment. Give the subagent one question or deliverable, the relevant decisions and file references, its edit boundaries, and a completion check. Run independent assignments in parallel and give each edited file one owner at a time.

Each subagent returns a short handoff with its outcome, changed files, checks run and results, and any blocker or decision needed. Link to detailed evidence when relevant and keep raw logs with the task. The lead uses these handoffs to accept the combined outcome or assign a specific follow-up.

## 3. Make it work, then make it better

Build the smallest usable version of the chosen outcome and exercise it through its normal entry point. Include the feedback a player needs to succeed. For example, a visible grab target and alignment cue belong in the first working fold. Refine the motion and appearance after that fold passes its check.

After polishing, repeat the original check and test the most relevant failure or recovery case. For camera input, distinguish a check with simulated gestures from one performed with a real webcam. Record which one you actually ran and any remaining verification.

If a required check cannot run, record what you tested, what remains unverified, and the exact steps needed to finish the check. Continue independent work and keep the acceptance item open until its stated check passes.

## 4. Keep progress current

Update `NOTES.md` whenever you reach a major accomplishment. Examples include a player journey working end to end, a PRD acceptance check passing, or a blocker being resolved. Also update it before handing off unfinished work.

Keep the current goal and checklist near the top. For each milestone, record what now works, how it was verified, what remains blocked or unchecked, and the next concrete action. The lead designates one subagent at a time to create or update `NOTES.md` from the milestone handoffs.

Keep `CLAUDE.md` and `AGENTS.md` in sync. Whenever the workflow changes, update both files together and verify they are byte-for-byte identical before submitting the change.

## 5. Submit PRs with evidence

Always include screenshots in the PR description. For a player-facing change, capture the actual running build at the moment that demonstrates the outcome. For an interaction, include the starting and resulting states when one frame cannot show both. For a change without a visible UI effect, capture the relevant test result, command output, or rendered document. Use a test camera feed or crop identifying details when capturing webcam UI, and label simulated input.

Embed the images so a reviewer can see them from the PR. Caption each with what to look for. Include the outcome, steps to reproduce it, checks performed, and any unverified behavior. Before submission, verify that the images render, the checks describe the submitted revision, and `NOTES.md` reflects its state.
