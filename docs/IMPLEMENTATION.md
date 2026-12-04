# Implementation log

## Current milestone

M0 · real microphone-to-slide vertical slice — application and authenticated model path work; live speech acceptance is blocked on Soniox credentials and microphone run.

## Key capabilities implemented

- Next.js 16 / React 19 local app with a custom Node HTTP + WebSocket server and one in-memory session state.
- Setup, presenter and audience views; PDF deck and Markdown/TXT import; fixed React slide renderer with eight layouts.
- Browser `getUserMedia` + AudioWorklet mono PCM16/16 kHz stream; server-side Soniox WebSocket adapter with partial/final tokens and speaker labels.
- DeepSeek JSON decision/slide call; strict Zod schema, evidence-reference and numeric-claim checks; bounded candidate buffer; presenter-only publish.
- Mainline/history navigation, display versioning, audience acknowledgement metrics, pause/stop cleanup.

## Real verification evidence

- `pnpm typecheck` — passed on the implementation in progress.
- DeepSeek authenticated model request through fnox — HTTP 200; returned JSON parsed successfully (50 tokens for the small smoke prompt).
- DeepSeek `/models` authentication check — HTTP 200.
- Authenticated DeepSeek generation smoke — `GENERATE`, valid flow slide, 948 provider tokens, clearly marked synthetic partial input. This does not prove microphone or pre-utterance timing.
- Eleven authenticated generation smoke samples with explicit layout objects — all `GENERATE`, one provider call each, 965–984 tokens, candidate ready in 1,511–2,019 ms (sample median 1,852 ms). Inputs were synthetic partial transcripts without project Q&A evidence; not an acceptance result for live speech.
- Real model + synthetic materials Q&A smoke — generated a source-based flow with two sourced claims and three evidence refs. The five-run pre-prompt-tightening set was 1,647–3,506 ms (median 3,227 ms; 3/5 needed the bounded evidence repair). After adding explicit exact evidence-ID instructions, two candidates were ready in 1,676 and 1,983 ms; a third request hit the 12 s timeout. This small, changing-prompt sample does not validate the ≤2 s Q&A P50 target.
- `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test` (4/4), and `pnpm build` — passed.
- `pnpm replay:mockdata` — passed with a fixed slide fixture: schema/evidence valid, Next published it, the audience snapshot contained no private transcript state, the Q&A branch returned to mainline C, and a stale candidate was removed after an intent change. This is deterministic state-flow evidence only; it makes no model call and provides no mic, speculative-timing, or generation-latency evidence.
- Added `/demo`, a visible step/play walkthrough of synthetic partial speech, correction/stale-candidate invalidation, prepared Q&A slides, presenter-controlled publishing, audience projection, and mainline recovery. Its second Q&A page explicitly marks the approver as unknown because the synthetic brief does not identify a person or role. No provider call occurs.
- Production server on port 3101 — homepage HTTP 200, session creation HTTP 201, browser rendered Setup view. Dev server on port 3100 — Setup to Presenter/Audience flow passed.
- Temporary three-page PDF plus Markdown uploaded through the running server; PDF.js extracted all three pages. Presenter Next committed page 1, rendered PDF canvas at 1280×720 with 6,521 non-white pixels; the Audience window showed the same frame and no transcript/control UI.
- WebSocket/API check — audience token cannot navigate; presenter Next is idempotent for duplicate command IDs; audience snapshot omits private session data; session teardown returns 404 afterward.
- Production navigation measurement — 30 pre-imported PDF page commands over local WebSocket; command-to-`display.committed` p50 0.17 ms, p95 0.59 ms, max 1.37 ms. This measures local state commit/broadcast, not audience paint.
- Production browser render acknowledgment — first PDF page ack at 159 ms (PDF draw 143 ms); next page of the cached PDF at 42 ms (draw 25.7 ms). Two samples are insufficient for a P95 claim; the cold sample exceeds the 100 ms end-to-end target. The audience now acknowledges only after the shared renderer paints the generated slide or finishes drawing its PDF canvas.
- Missing-provider fallback — a real session start without `SONIOX_API_KEY` moves to `degraded`; Stop moves it to `ended` and clears transcript state. No audio capture was started.
- Production presenter UI without Soniox configuration — live-listening control is visibly disabled, while presentation/navigation remain available.
- Content validation now rejects unsupported live-statement claims that omit their transcript evidence reference; covered by the core slide-contract test.
- Candidate previews are ranked by the model's relevance/utility scores, capped at three, and locked previews survive intent changes; old ready previews are invalidated when the predicted intent changes.
- First local PDF heading assertion expected an exact title; PDF.js correctly extracted title plus body, so the check was corrected to a prefix assertion and passed. No product defect was found.
- Soniox WebSocket/audio requirements reviewed against the official current API reference; no authenticated stream run yet.

## Remaining critical tasks

- The user will add `SONIOX_API_KEY` later using `fnox set SONIOX_API_KEY`; the fnox MCP cannot open its secure input page in this client.
- After key entry, restart with `fnox exec -- pnpm dev`; verify actual mic partial/final transcription, DeepSeek-generated page, pre-end speculative timing, Next publish, audience sync, and stop cleanup.
- The most recent live DeepSeek replay attempt returned HTTP 402; provider availability must be rechecked before the next real generation run. The deterministic mock replay does not replace that check.
- Measure audience-render acknowledgment and actual live generation/cancellation metrics. No live audio timing has been measured.
- Exercise live Q&A generation, correction cancellation, stale result rejection, and network/model failure recovery with real session events.

## Current blocker

No Soniox key exists in fnox or the local configuration document, so live streaming speech cannot be authenticated. DeepSeek credentials are available and were individually tested. Browser and production-build verification have started; microphone acceptance remains untested.

## Next action

When the user adds the Soniox key, restart the service and run the authorized real microphone-to-slide acceptance without synthetic speech; then record live transcript, speculative timing, audience acknowledgment, and stop cleanup evidence.
