# Presenter operational console
Source audit 2026-12-04 at 28cfcaf. The Presenter uses a presenter-only projection of the authoritative session: active jobs, bounded recent metrics, actual preview acknowledgement, last decision, branch/history, and current audience display acknowledgement. Partial input is labelled; no progress is fabricated. Decision and slide generation share a request, so they are not reported as separate measured stages. Audience acknowledgement means at least one connected audience rendered the current display version. Audience snapshots exclude this private console. No new dependencies.

## Local acceptance evidence

- `pnpm typecheck`, `pnpm test` (8/8, including the TTL/lock rule), and `pnpm build` passed after the final code change. The old production process was stopped before building. Production runs on port 3102 with the server-side key injected by fnox; `/api/status` reports `deepseek-flash` available and speech unavailable.
- Production browser checks: Setup loaded cleanly. A spontaneous Simulator question produced a real DeepSeek `GENERATE` result and a schema-valid, explicitly hypothetical comparison page in 4.7 s. The model request began at 16:39:35, before the utterance completed at 16:39:37; the preview was ready at 16:39:40. The presenter locked and published the candidate at 16:39:44. Audience paint ACK arrived in 34 ms.
- Audience disconnect/reconnect was performed by closing and reopening its browser tab. Presenter changed to `No audience connected` / `0 connected`; after reconnect it reported `1 connected` and acknowledged the same published frame. The reconnect paint metric was 113.7 s because it includes the time with no audience window; it is not render latency.
- The expired-candidate regression is now verified in the rebuilt browser: after the 20 s TTL, status and preview showed `Expired`, the action label changed to `Expired` and the lock button was disabled. An attempted click timed out specifically because the button was disabled. Locking a fresh candidate before TTL still allowed publication after the explicit lock.
- Pause, resume and stop all changed live input/intelligence states and emitted their corresponding events. Stop changed both states to `Stopped`. Earlier browser runs exercised actual `NOOP` and separate presenter/audience speakers. Real-model generation and paint timings are observations from this run, not performance acceptance across a representative sample.
- Screenshots visually inspected: production Setup and the published Audience page at 1200×739. The Audience slide stayed 16:9, contained only its published comparison and disclosure, and exposed no transcript or private console. Presenter was inspected in the browser snapshot and screenshot; a screenshot of the full console top viewport was not captured in this pass.

## Not verified in this pass

- Live correction while an LLM request is in flight and its cancellation/stale-result behavior; core tests cover correction invalidation, but this was not replayed in the browser.
- A fresh provider/model failure, prepared-PDF rapid paging, or a populated mainline Q&A branch returning to its next original page.
- Physical microphone/Soniox remains deferred. Do not treat the partial browser pass as full status-console or end-to-end acceptance. No fixed model output or fabricated metrics were used.

Do not treat the above partial browser pass as full status-console acceptance. No fake metrics or fixed AI output were used.
