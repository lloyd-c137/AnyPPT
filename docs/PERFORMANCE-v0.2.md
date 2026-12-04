# v0.2 verification report · 2026-12-04

Status: simulated-input / real-intelligence functional path verified; performance acceptance is incomplete. Physical microphone/Soniox is DEFERRED.

## Commands and environment

Local Node 24.16.0, pnpm 12.9.1, macOS. `git fetch origin` + `git merge --ff-only origin/codex/anyppt-mvp-v0.1` synchronized specification 7cdfaa4. Ran `pnpm typecheck`, `pnpm test` (7 tests), `pnpm build`, `pnpm replay:mockdata`; production app started with `PORT=3104 NODE_ENV=production fnox exec -- pnpm start`. Default start port remains 3000.

Real requests: `fnox exec -- pnpm smoke:model` initially failed HTTP 402. Browser arbitrary-input request also failed 402 privately while preserving presentation. Later `pnpm replay:real` against the credential-injected server succeeded; provider availability changed during the run. A direct `pnpm exec tsx scripts/smoke-materials.ts` failed without injected credentials; the corrected fnox invocation succeeded (1,993 ms, 1,458 tokens, one call, two sourced claims). `pnpm exec tsx scripts/check-prepared.ts` then used the running fnox-backed local service to create and delete disposable real-model sessions. No key was printed or stored in the repository.

Evaluation: `pnpm exec tsx scripts/measure-paint.ts` with a real browser audience, `pnpm exec tsx scripts/evaluate-real.ts`, plus `EVALUATION_MODE=reactive EVALUATION_LIMIT=4 pnpm exec tsx scripts/evaluate-real.ts`. `ANYPPT_URL=http://localhost:3104 pnpm exec tsx scripts/check-prepared.ts` imported a generated synthetic PDF + note and tested real Q&A, page retrieval, branch recovery and locked-candidate revocation. Scripts create disposable sessions and delete them afterward. Raw results are `evaluation-v02-speculative.json`, `evaluation-v02-reactive.json`, `prepared-v02.json`; no human recordings or private documents.

## Measurement

Each evaluation case uses a fresh session, same configured DeepSeek model (`deepseek-flash`), same prompt/configuration and no imported material. Speculative mode releases 75% of the synthetic speech, holds for 3 seconds, then releases the observed final; reactive mode releases only that final at the same time. Each case waits 4.5 seconds after final for observation. No future text or evaluation annotation is provided to the model. These timings represent simulator release, not physical speech recognition.

| Measurement | Actual observation | Interpretation |
|---|---|---|
| Annotated visual needs | 20/20 obtained schema/evidence-validated candidates | Candidate availability, not independent human usefulness scoring |
| Ready before final | 16/20 (80%) | Timely candidate proxy; four candidates were late |
| Started before final | 20/20 successful visual cases (100%) | Actual request/utterance timestamps; not proof of predicting the unspoken subject |
| Simple generation request-to-candidate-ready | n=20, P50 1,994 ms, nearest-rank P95 4,049 ms, max 4,335 ms | Excludes browser pre-render, network input release delay and paint |
| Idle conversation | 2/2 NOOP, no candidates | Narrow positive result, not a general NOOP quality score |
| Same first four cases, speculative vs reactive | P50 1,887 vs 2,098.5 ms request-to-ready | Small stochastic comparison; early launch is the principal advantage |
| Provider token usage | speculative 22 cases 29,771; reactive 4 cases 5,206 | Actual provider-reported usage; cost not calculated without verified rate/invoice |
| Prepared-material Q&A, fresh generation | n=3, request-to-schema/evidence-validated-candidate-ready P50 3,888 ms, nearest-rank P95 4,608 ms | Exceeds the 2s P50 target; excludes speech release, browser pre-render and audience paint |
| Prepared-material Q&A, candidate availability | n=5, P50 2,513 ms, nearest-rank P95 4,608 ms; 3 newly generated, 2 reused prior generated pages | Reuse is reported separately; not a pure generation latency distribution |
| Prepared-material Q&A usage | 5 real DeepSeek requests, 10,185 provider-reported tokens total, one call per request | No repair calls in this sample; cost not calculated without a verified rate/invoice |
| Adoption | two actual browser-generated pages published by Next | No representative adoption-rate estimate |
| Local navigation-command to actual audience paint acknowledgment | n=30 cached PDF/history commands: P50 28 ms, P95 50 ms, max 128 ms | Actual styled browser render acknowledgment, not physical keyboard timing; one >100ms sample, no general performance guarantee |
| Critical fabricated project facts / erroneous publication | None observed in inspected synthetic cases | General concepts and hypotheses dominate this set; not a guarantee |

The first paint run was invalidated because rebuilding while a production server was running left its asset manifest stale and CSS unavailable. After restarting the service, styles were visually verified and the 30-command run was repeated. Only the second run is retained in `paint-v02.json`. Stop the local production server before rebuilding it.

Candidate-ready metric denotes server validation. Actual preview acknowledgment is separately recorded as candidate.prerendered, and audience paint as audience.rendered. Protocol tests explicitly send preview ack for state checks; those are never counted as real rendering or paint evidence.

## Functional acceptance

| Scenario | Result / evidence |
|---|---|
| Simulator without Soniox | PASS, actual Setup → Presenter → Simulator, no mic access |
| Arbitrary Zero Deck + continuous Q&A | PASS in browser: Chinese seed-library topic, then unpreset variety-mismatch follow-up; real generated flow slides published by Next |
| NOOP | PASS in two actual-model idle cases |
| Existing-page reuse | PASS, actual model selected original PDF page B instead of generating a replacement |
| Pre-final useful generation | PASS, raw request/ready/utterance timestamps; 16 candidates ready before final |
| Dagre topology | PASS browser inspection of cycle fixture and actual-model architecture samples |
| Line/bar and signed data | PASS browser fixture inspection of -20, 0, 35, -10, true line and bar, zero baseline |
| Generated visual quality | 20 actual outputs reviewed in browser thumbnail batches plus live generated pages at audience size; eight base families reviewed in the labeled synthetic renderer gallery at full canvas, with no measured DOM text overflow in inspected samples. Dense five-step composite prompted full-width flow adjustment. Quality remains subjective; long graph labels may need compression |
| Next, Q&A insertion, mainline recovery | PASS actual-model PDF protocol check: A/B → five natural Q&A turns (3 newly generated, 2 reused) → C; actual browser Next and dual-view sync separately verified |
| Correction / locked stale candidate | PASS shared reducer tests and actual-session protocol check: incremental correction revokes lock and stale ID cannot publish |
| Privacy / audience reconnect | PASS observed audience committed slide, no transcript/reasoning; snapshot redaction and imported page navigation checks |
| Provider/network failure | Historical real HTTP 402 and controlled local HTTP 401 rejection preserved the display. In a fresh production browser run, one partial-triggered request surfaced `TypeError: fetch failed`; the final-segment request then succeeded and its validated slide was published. Cause of that transient failure was not isolated, so it is not counted as a controlled provider-outage test. A 3s browser offline toggle did not close localhost WebSockets; an explicit Audience tab close/reopen did record server-side audience count 1 → 0 → 1 and disconnect/connect events in a disposable Zero Deck session. General network-disconnect chaos and committed-frame restoration after transport loss NOT EXECUTED in this run |
| Pause, resume, stop | Browser pause froze release; protocol stop clears transcripts; reducer rejects paused events and cleanup cancels timers/jobs |

Missing broad gates: independent visual-demand/adoption scoring, physical-keyboard timing and broader end-to-end paint distributions, larger/more varied grounded Q&A latency samples, all-family phone-size review, same-model json-render visual/reliability comparison. The five prepared-material Q&A samples include repeated questions in one synthetic-material session; two reused prior generated pages and only three measure fresh generation. Full-size gallery inspection covered all eight labeled synthetic families; mobile Setup/Presenter and one live Audience flow were checked at 390×844. Portrait Audience preserves 16:9 with letterboxing, which makes the slide small; use landscape/full-screen. Do not describe all performance targets as passed. Schema/evidence checks cannot prove semantic truth; number/unit/label checks are conservative lexical checks and do not fully bind metric context or time period.
