# Motion Graphics Implementation Plan

**Goal:** Let AI Director answer a story beat with an editable motion graphic it composes from footage understanding, and let editors refine it by hand.

**Architecture:** `graphic.js` (shared by client and server) holds the spec validation, anchors, style presets, `safeArea`, the layout solver and `paintGraphic`. `storyboard.js` adds `plan_storyboard` and the apply step. The existing `gen` clip type carries `g`. See `2026-12-21-motion-graphics-design.md`.

**Tech Stack:** JavaScript, Canvas 2D, Python build, Node tests.

Each phase is one pull request. Every phase starts with failing cases in `tests.mjs` and ends with `bash check.sh` passing.

## Phase 1: render core

1. Add tests for spec validation and limits, anchor resolution and fallback, `safeArea`, the solver, and deterministic `paintGraphic` with a recording mock canvas.
2. Create `graphic.js`. Concatenate it in `compile.py` into both the client script and the server source, like `dialog.js`.
3. `server.js`: accept `type:'gen'` with `g` in `validate()`, plus the optional `look`. Keep `MAX` limits.
4. Client: route `gen` in `paintClip` to `paintGraphic`. Remove `SC` and `scene()`. Migrate legacy `sc` clips on load. Move the caption clamp constants into `safeArea`.
5. Verify in the local preview: preview and export frames match, and frame time is under 2 ms at 1080×1920.

## Phase 2: editing

1. Add tests for inspector field ranges, the safe-area guide staying out of export, and library insertion.
2. `inspector.js`: add the `Grafik` type with `Konsep`, `Lapisan` and `Animasi` tabs, built from the same spec table as validation.
3. Add the library tab `Grafik` with a blank graphic and example specs. Add the preview guide toggle.
4. `design/README.md`: add the Grafik section and tokens. Check controls at 1100px and 400px.
5. Tune the `safeArea` values against platform screenshots.

## Phase 3: AI Director

1. Add tests for `region` in `checkedMoments`, `plan_storyboard` resolution, warnings and `previewId`, the apply step, `technical()` graphics alerts and the `reviewSchedule` anchors.
2. `sequence.js`: accept the optional `region`.
3. Create `storyboard.js`: `plan_storyboard`, and `edit_clips` `settings.storyboard` using the `assemble` simulate-then-commit flow, including the speaker inset treatment.
4. `server.js`: add `controls.graphics` to `controlGuide()`.
5. `editorial.js`: add the `graphics` stage and the alerts, and bump the standard to 2.1. `review.js`: sample graphic anchors.
6. Add `{beat:n}` anchors from the project music map.

## Phase 4: acceptance

1. Re-edit the photobooth video through `plan_storyboard`. Review the storyboard with the user before applying.
2. Rebuild the artifact. Confirm the bridge passes the new fields and that `review_frames` works.
3. Record the outcome and follow-ups in this file.

## Phase 1 notes

- Style and accent are per clip (`g.style`, `g.accent`). `snapshot()` only keeps clips, tracks, markers, ratio, media and master, so a project-level `look` needs a client change. It moves to phase 2.
- A `dot` may carry `points` for the `trail` behaviour. Pendulums are a `line` with `swing`, and `size` draws the bob.
- `SC` and `scene()` stay in `base.html` as dead code. `compile.py` takes line ranges from that file, so removing them belongs with the next `base.html` cleanup. `paintClip` no longer calls them.
- No migration is needed. Studio loads projects only through the server, which never accepted `gen`.
- The caption clamp still uses its own 10–79% constants. Moving them into `safeArea` changes caption placement, so it waits for the phase 2 tuning.
- Labels use 4% of the short side, up from 3.4%, after checking them on a phone-sized frame.
