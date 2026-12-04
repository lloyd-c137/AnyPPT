# Implementation log

## Current milestone

v0.2 M0–M5 functional acceptance is substantially exercised; broader visual and performance acceptance remain partial. Real DeepSeek became available after an initial HTTP 402. Status: SIMULATED INPUT / REAL INTELLIGENCE, performance acceptance PARTIAL. Soniox physical input DEFERRED.

## Key capabilities

- Formal Setup defaults to Simulator; optional PDF/MD/TXT, Zero Deck, input source and fixed session theme. Presenter/Audience remain the same production flow; `/demo` stays a labelled fixed walkthrough.
- Simulator arbitrary speech, roles/speaker IDs, incremental partial/final/revision events, 0.5/1/2x, pauses/resume, stop, timed JSON scenarios with overlapping speakers and corrections. Only released text reaches the model.
- One shared transcript reducer for Simulator/Soniox; duplicate rejection, bounded context, stable partial scheduling, real structured DeepSeek decision+slide, bounded repair, concurrency/rate/token limits and authentication/billing failure circuit breaker.
- Relevant completed-segment tasks survive normal transitions. Corrections revoke even locked candidates. Epoch/evidence-version/source-prefix validation rejects stale output; preview ack and TTL gate atomic Next. Original pages, history and Q&A branch anchors preserved, including retrieved original Q&A pages.
- Dagre 3.1.4 replaces manual graph layout; ECharts 6.1.0 modular SVG correct line/bar/signed values; MiniSearch 7.2.0 with Intl.Segmenter replaces substring scan. Eight base layouts plus bounded supporting text, shared renderer/theme, CJK, DOM overflow rejection and paint ack.
- Actual upstream files/commits/licenses inspected, json-render experiment run without adding a second product renderer; evidence in docs/05-research.md.

## Real verification

- Loading failure follow-up: old port 3102 returned HTML with a deleted CSS chunk (HTTP 500) after another production build replaced `.next`. Stopped obsolete servers and rebuilt; added one production/build process lock per checkout and explicit Presenter recovery for missing browser credentials / closed session (WS 1008). Canonical local recovery entry is port 3102; restarting clears in-memory sessions.
- Follow-up verified: typecheck, 7 core tests and guarded build passed. While the repaired production server was running, `pnpm build` was refused and BUILD_ID stayed unchanged. Home and the reported Presenter route returned 200 with all 9/11 referenced JS/CSS assets also 200. In the actual Chrome tab, Reload showed the recovery page; Return to setup → Start presenting → Start simulator reached a connected new session with the private input panel open.

- `pnpm typecheck`, `pnpm test` (7/7), `pnpm replay:mockdata`, `pnpm build` passed. Fixed mock replay is only deterministic regression evidence.
- Browser arbitrary Chinese Zero Deck → real model flow → Next → Audience, then spontaneous Q&A → second real flow → same audience frame. No transcript/reasoning on audience.
- 22 real model cases: 20/20 annotated visual needs returned candidates, 2/2 idle NOOP; 20/20 successful tasks started before final and 16/20 ready before final. Generation P50 1,994 ms, P95 4,049 ms. Tokens: 29,771. Four-case reactive P50 2,098.5 ms versus same four speculative 1,887 ms. No future script supplied.
- Actual-model prepared PDF/note protocol test: B → Q1/Q2 → C, existing PDF page retrieved, locked candidate revoked on incremental correction, stale publish rejected, public snapshot redacted, Stop cleared transcripts. These protocol acks are not browser-paint evidence.
- Browser inspected signed line/bar and cycle fixtures, plus 20 recorded real-model outputs at thumbnail size and Chinese audience pages at full size. Five-step composite density led to a full-width adjustment. No observed critical project-fact invention in this synthetic set.
- Fresh provider failures (402), missing-environment invocation, one json-render API signature mismatch and one gallery TS inference error were observed and resolved/reported, not hidden as success. Provider now responds; 402 is historical evidence, not a current blocker.
- Styled production browser navigation-to-paint acknowledgment: 30 cached PDF/history commands, P50 28 ms, P95 50 ms, max 128 ms; this is not physical keyboard timing. First run was invalidated for stale CSS after a rebuild; restarted service and repeated successfully.
- Latest console follow-up: production browser verified real DeepSeek generation started before utterance final, candidate lock and Next publication, audience paint ACK (34 ms), audience disconnect/reconnect and frame re-ACK, plus pause, resume and stop. A real generated comparison was visually inspected in the isolated 16:9 Audience view. Fixed TTL-driven lock-button refresh; in the rebuilt browser an expired candidate showed a disabled `Expired` action, while a fresh locked candidate published and painted correctly. Rechecked correction event semantics in the browser: a completed candidate was invalidated and logged as `Speech corrected` / `Candidate invalidated`, without claiming an idle request was canceled. Core test confirms a genuinely active job is aborted and counted. `pnpm typecheck`, `pnpm test` (8/8), and `pnpm build` pass. Exact evidence and remaining unverified cases are in `docs/CONSOLE-STATUS.md`.
- Latest production-browser acceptance after synchronization: imported a temporary, synthetic three-page PDF, rapidly paged A→B→C and back, with no browser console errors. From B, a real audience-role question caused an initial NOOP, then retrieval of existing page B for a matching question, and a separate real GENERATE produced a hypothesis-labeled triage flow. With a locked Q&A candidate prepared while B was current, Next first completed history to C as designed, then published Q; Return to mainline returned to C and the Audience acknowledged the restored page. This reproduced a recovery bug where history browsing left `mainCursor` stale. Candidates now retain the mainline anchor from request start and history restoration updates the cursor. A focused regression test covers the full sequence.
- A second live run exercised expiry and recovery: an expired preview could not be locked; attempting Next showed the recovery message. After a subsequent real candidate arrived and was published, the stale expiry message cleared. The final production build and browser session also rendered an actual generated 16:9 Audience flow with a hypothetical disclosure and no transcript/private console. Presenter top viewport and Setup were captured and visually inspected. Final gate: `pnpm typecheck`, `pnpm test` (9/9), `git diff --check`, `pnpm build`; server was stopped before build, restarted via fnox, `/api/status` reported generation available and speech unavailable, and `/` returned HTTP 200. Session was stopped and the formal root reopened.
- Full methods, commands, raw artifacts, actual outcomes and measurement limitations: docs/PERFORMANCE-v0.2.md.

## Remaining critical tasks / limits

- Physical-keyboard-to-paint timing, independent usefulness/adoption scoring, browser correction during an active model request and a fresh provider failure remain unverified. PDF rapid paging and a populated PDF Q&A branch return passed in the latest production-browser session. Historical provider HTTP 402 behavior is documented. No complete performance acceptance claim.
- json-render actual-model comparative quality/cost/latency has not been established; one React contract retained. Limited composite layouts and lexical evidence validation have known ceilings.
- Inspect all layout families on mobile/full audience size; current generated sample is mostly flow/comparison/diagram. Long graph labels and dense composite text may require compression. The user Chrome tab was not accessible through CUA in this chat; Playwright production browser acceptance passed.

## Current blocker

No credential blocker after provider recovered. Remaining acceptance gaps are listed above. Do not mark the entire long-horizon goal complete from raw candidate counts. Soniox is deferred by v0.2 scope.

## Next action

Finish remaining independent usefulness, active-request correction and failure-path checks where practical; keep README and Draft PR #1 aligned. Do not mark the long-horizon goal complete while any required external or acceptance evidence remains missing.
