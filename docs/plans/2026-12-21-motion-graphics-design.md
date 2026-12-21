# Motion graphics B-roll

Status: proposal for review. No code in this change.

## Problem

AI Director understands footage (`technicalIndex`, `checkedMoments`), turns a brief into a treatment (`directionBrief`) and orders story beats with evidence (`plan_sequence`). Every beat can only be answered with footage. When the speaker explains something abstract (a tech stack, a process, a number) and no footage shows it, the editor has nothing to cut to.

The workaround so far was rendering graphics outside Studio and importing them as video. That bypasses the whole system: the text is baked in, nothing is editable, the AI does not know the clips are graphics, QC cannot check them, and nothing enforces safe zones or a house style. The results looked generic for the same reason.

## Goals

1. A graphic is a first-class clip: editable in the inspector, drawn by the same canvas as preview and export, with keyframes, `ain`/`aout`, transitions and freeze.
2. The AI defines each graphic from its understanding of the footage and the story. There is no fixed template list. It composes primitives and motion behaviours, timed to the words being spoken.
3. Taste is enforced by the system, not remembered by the model: one style layer, hard limits on density, automatic layout inside safe zones, and QC.
4. A storyboard step makes the picture decision for every beat reviewable before anything is written.

## Non-goals

3D, image or video assets inside a graphic, Lottie import, per-character text animation (`kinetic.js` already covers kinetic type), and audio-reactive motion beyond beats.

## Where it fits

```
footage understanding -> treatment -> story beats -> storyboard (new) -> assembly -> review_frames / editorial_qc
                                                        |                    |
                                                        v                    v
                                              graphic spec (new)     gen clips on the timeline
                                                                             |
                                              style + layout (new) -> graphic renderer (new) -> canvas
```

`plan_storyboard` decides, per beat, what the viewer sees. Assembly writes `gen` clips. The browser draws them with `graphic.js`, reading the style layer and the layout solver. `review_frames` samples them, and the QC result flows back into the storyboard.

## 1. Data model

The `gen` clip type already exists in the client. `kindOf` puts it in the video lane, `render()` draws it, `joinsAt` allows transitions, and freeze and rotate accept it. It draws the legacy `SC` scenes through `scene()`. `validate()` in `server.js` only accepts `media`, `text` and `fx`, so no saved project contains `gen`. This design reuses the type and replaces `SC` and `scene()`.

```js
{id:'c12', type:'gen', name:'Tech stack', start:18.1, dur:11.2, track:3, in:0,
 g:{v:1,
  concept:'One core idea, two technologies joining it',  // why this graphic exists, <=200 chars
  place:'full',            // full | over | side
  style:'garis',           // style preset id, optional (project default)
  accent:'#acdcec',        // optional, overrides the style accent
  layers:[ /* <=12 */ ]},
 // existing fields keep working: op, x, y, rot, keys, ain, aout, tr
}
```

### Layer

```js
{id:'l1', shape:'ring', at:[0,0], size:.32, ink:'muted', stroke:'hair',
 text:'Next.js',           // text and number shapes only
 points:[[...]],           // path only, <=16 points
 count:3,                  // ring, dot and grid repeat
 behave:[ /* <=3 */ ]}
```

| Field | Values |
| --- | --- |
| `shape` | `dot`, `ring`, `arc`, `line`, `path`, `grid`, `text`, `number` |
| `at`, `size` | Graphic units. `[-1,1]` covers the layout box from the solver, not the frame, so a spec adapts to 9:16, 16:9, 1:1 and 4:5. |
| `ink` | `ink`, `muted`, `accent`, `paper`. Roles only, never hex. |
| `stroke` | `hair`, `base`, `bold`. Mapped by the style layer. |

### Behaviour

```js
{kind:'orbit', from:{word:41,t:6.02}, to:{frac:.8,t:9.0}, radius:.6, turns:.25, ease:'out'}
```

| `kind` | Meaning | Parameters (bounded like `FX_TUNE`) |
| --- | --- | --- |
| `enter` | Fade and scale in | `scale` |
| `draw` | Stroke reveals along its length | `dir` |
| `orbit` | Rotates around a centre | `radius`, `turns` |
| `sweep` | Radar-like rotating wedge | `width`, `turns` |
| `swing` | Pendulum with damping | `angle`, `damping` |
| `trail` | Moves along `points`, leaving fading copies | `copies` |
| `count` | Number counts up to `text` | `from` |
| `pulse` | Breathes in scale and opacity | `amount`, `rate` |
| `spring` | Overshoots and settles at a target | `stiffness` |

### Anchors

An anchor is one of:
- `{s:2.4}`: clip-local seconds;
- `{frac:.5}`: a fraction of the clip;
- `{word:i}`: a `read_dialogue` word index, the same indices `edit_dialogue` accents use;
- `{beat:n}`: a beat of the project music, phase 3.

The server resolves every anchor to clip-local seconds when it plans or applies, and stores the result as `t` next to the anchor. The renderer only ever reads `t`. Rendering stays a pure function of time, and export never depends on the transcript. When a word anchor cannot be resolved (no transcript, or the word is outside the clip), the server keeps the previous `t` or falls back to `frac`, and returns a warning.

### Limits

Validation enforces these limits. They are the main guard against cluttered graphics.

- At most 12 layers and 3 behaviours per layer.
- At most 2 text layers and 8 words in total across text layers.
- One accent colour. At most 3 layers use `ink:'accent'`.
- `dur` must be at least `0.6 + 0.3 × words` seconds (reading time).
- `concept` is required. It states the idea in one sentence, and QC and the storyboard show it.

## 2. Style layer

A style preset is one object in `graphic.js`:

```js
const GSTYLES={
 garis:{paper:'#0d0d0c', ink:'#f0eee6', muted:'#6f6d66', accent:'#acdcec',
        stroke:{hair:.0016, base:.0028, bold:.0045},   // fraction of the short side
        type:{family:'biasa', weight:500, size:.034, track:.12, case:'sentence'},
        motion:{ease:'out', enter:.45, stagger:.08}}
}
```

- Version 1 ships one preset, `garis`: monochrome thin line work with one accent, close to the references discussed.
- The project chooses a preset and accent in `look:{graphics:'garis', accent:'#acdcec'}`. This is a new optional project field, validated, and settable from the brief's `look`.
- Tempo follows story energy: behaviour durations scale by `1.15 - .3 × energy`, so a calm beat moves slower than an energetic one.
- `design/README.md` gets a short "Grafik" section that mirrors the preset, so people see the same values the code uses.

## 3. Layout and safe zones

One function, `safeArea(ar)`, becomes the single source for every overlay:

| Ratio | Content area (x, y as % of frame) | Caption band (y) |
| --- | --- | --- |
| 9:16 | x 6–88, y 13–60 | 62–79 |
| 4:5 | x 6–94, y 10–62 | 64–80 |
| 1:1 | x 6–94, y 8–64 | 66–82 |
| 16:9 | x 5–95, y 8–66 | 68–84 |

These are starting values, to be tuned against real platform screenshots in phase 2. 9:16 reserves the right rail and the bottom fifth for platform UI. Caption layout keeps its current behaviour: `captionLayout` already clamps to 10–79% of the frame height, and phase 1 moves those constants into `safeArea`.

The solver turns `place` into a layout box:
- `full`: the content area, with the paper background painted;
- `over`: the largest free rectangle inside the content area that avoids the subject `region` of the footage underneath (see section 5), drawn over the footage without background;
- `side`: half of the content area, away from the subject.

If the box is smaller than a minimum (25% of the short side), the solver returns a warning instead of shrinking text below the style size.

A preview toggle draws the content area and caption band as a guide. The guide is never exported.

## 4. Rendering

- `graphic.js` is shared by client and server, the way `dialog.js` already is. It holds validation, anchor helpers, `safeArea`, the solver, `GSTYLES` and `paintGraphic(g, c, t, W, H)`.
- `paintGraphic` is deterministic. It has no `Math.random`; any noise is seeded from the clip id. Preview, export and `review_frames` produce the same pixels.
- `paintClip` calls `paintGraphic` for `gen`. `scene()` and `SC` are removed.
- Budget: at most 2 ms per frame at 1080×1920 with 12 layers, measured in phase 1 on the local preview.

## 5. AI Director

**Subject region.** `checkedMoments` accepts an optional `region:[x,y,w,h]` (fractions of the frame) for where the subject is. The layout solver uses it for `over` and `side`, and QC uses it.

**Storyboard tool.** `storyboard.js` adds a read-only `plan_storyboard`, modelled on `plan_sequence`. Input:

```js
{revision, beats:[{
  from:12.0, to:18.1,                 // timeline seconds
  words:[30,52],                      // read_dialogue indices spoken in this beat
  purpose:'explain how photos become characters', energy:.6,
  picture:{kind:'graphic'|'overlay'|'speaker'|'footage'|'split',
           src:'m3', from:2.2,        // footage and speaker
           graphic:{...g}},           // graphic, overlay and split
  reason:'abstract process, no footage shows it',
  evidence:[{src:'m3', from:2.2, to:8.5}]   // moments the decision relies on
}]}
```

It returns resolved anchor times, layout boxes, warnings (limits, reading time, safe area, subject overlap, beats without a picture) and a `previewId` computed the same way as `assemblyPreviewId`. Nothing is written.

**Applying.** `edit_clips` gains `settings:{storyboard:{plan, previewId}}`, in the same simulate-then-commit flow as `assemble`. It writes `gen` clips to a graphics lane above the main video lane. For `overlay` and `split`, it applies an inset treatment to the speaker clip using the existing mask and keyframe fields (`mask`, `zm`, `x`, `y`, `my`, `keys`).

**Guidance.** `controlGuide()` gets `controls.graphics`: the vocabulary, limits, anchor rules, and when to use a graphic.
- Use a graphic for an abstract idea with no footage, a process, a number, or a short list of up to three items.
- Avoid one over emotional moments and `keep` moments with expression.
- Default density is at most one graphic per 6–8 seconds unless the brief asks for more.

**QC.**
- `standard.stages` gets a `graphics` stage: one idea per graphic, readable in time, inside the safe area, not covering protected moments, consistent with the style.
- `technical()` reports `gen` clips that break limits, read too fast, leave the content area, or overlap a `keep` moment's region.
- `reviewSchedule()` samples every resolved anchor of `gen` clips, so `review_frames` shows each step of the motion.

## 6. Editing UI

- Inspector type `Grafik`, with tabs `Konsep` (concept, text, accent, placement), `Lapisan` (per-layer parameters from the spec table) and `Animasi` (existing).
- Library tab `Grafik`: one blank graphic and a few example specs to start from. Examples are data, not templates, and the AI is not limited to them.
- Every control follows `design/README.md`. There are no new sizes without tokens.

## 7. Compatibility

- Server: the version-2.0 `standard` becomes 2.1, because a stage is added. Stored reviews keep their version key.
- Legacy `gen` clips with `sc` and no `g` can only exist in local, unsynced projects. On load they become a blank `full` graphic with the same name and timing, and a toast says so.
- The artifact build needs no bridge change, because graphics are project data and the artifact bridge stores `/project` as sent. Verify a round trip with `gen` clips in phase 4.

## 8. Testing

- `tests.mjs`:
  - validation bounds and limits;
  - anchor resolution and fallback;
  - `safeArea` per ratio;
  - the solver avoiding a region;
  - deterministic `paintGraphic` (the same pixels twice, using a mock canvas that records calls);
  - `plan_storyboard` warnings and `previewId`;
  - `technical()` graphics alerts;
  - legacy `gen` migration.
- `check.sh` stays green at every phase.
- Manual: preview versus export frame equality at three times per clip, and a frame-time measurement.

## Open questions

1. The accent for `garis`: keep `#acdcec` (the Studio clip colour) or use a Takaloka brand colour?
2. Should version 1 ship more than one style preset?
3. Should `{beat:n}` anchors wait for phase 3, or are they needed earlier for music-led edits?
4. Should the 9:16 safe values target Reels, TikTok, Shorts or the strictest of the three?
