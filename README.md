# AnyPPT

**The next slide doesn't exist. Yet.**

AnyPPT is a predictive, environment-aware presentation engine. It listens to an authorized live conversation, understands the presentation and its source materials, anticipates what the presenter may need next, and prepares a slide before the presenter advances.

AnyPPT 是面向现场表达的预测式演示引擎，而非另一个演讲前生成 PPT 的工具。它让演示适应人，而不是让人适应演示。

## Core experience

1. Import an existing deck and optional supporting material, or start with a blank presentation.
2. Start a live session with participant awareness and permission.
3. Speak naturally. AnyPPT continuously interprets speech and context, retrieves existing slides, and speculatively generates missing visual material.
4. Press Next. The selected ready slide appears immediately; the presenter remains in control.
5. During Q&A, prepare relevant evidence or clearly labelled live analysis, then return to the original presentation path.

## Design principles

- Zero-prompt interaction during the presentation.
- Predict before demand, not merely transcribe after speech.
- Reuse existing material before generating new content.
- Never automatically expose speculative content to the audience.
- Never invent research results, measurements or completed work.
- Web-native rendering, stable layout and graceful offline fallback.
- One application, one session state machine; reuse existing infrastructure.

## Specification

- [Product & UX](docs/01-product.md)
- [System architecture & live inference](docs/02-architecture.md)
- [Data, rendering & interfaces](docs/03-contracts.md)
- [Implementation & evaluation](docs/04-roadmap.md)
- [Research & reuse decisions](docs/05-research.md)

Status: **v0.2 SIMULATED INPUT / REAL INTELLIGENCE · performance acceptance PARTIAL**. Simulator is integrated into the formal application, with actual DeepSeek decisions and slides. Real Zero Deck, Q&A, partial-triggered generation, PDF retrieval and mainline recovery have been exercised. Provider availability recovered after an initial HTTP 402. Physical Soniox acceptance is deferred. See [active specification](docs/MVP-v0.2.md), [Presenter console acceptance](docs/CONSOLE-STATUS.md), [implementation evidence](docs/IMPLEMENTATION.md) and [measured results](docs/PERFORMANCE-v0.2.md).

## Run locally

Requirements: Node.js 22.13+ and pnpm 12+.

```sh
pnpm install
fnox set DEEPSEEK_API_KEY
fnox exec -- pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). API keys stay on the Node server. If you use another local secret manager, provide `SONIOX_API_KEY`, `DEEPSEEK_API_KEY`, and optionally `DEEPSEEK_MODEL` as server environment variables. `.env.example` lists those names; never commit the values.

For a production build, stop the running app, run `pnpm build`, then `PORT=3102 NODE_ENV=production fnox exec -- pnpm start`. Keep one production server per checkout. The build/start scripts reject overlapping production processes or builds so live pages cannot reference deleted assets. Restarting the server clears in-memory sessions; start a new presentation from Setup. Presenter access belongs to the browser tab that created the session, so copying its URL into another browser does not transfer access.

Setup supports optional PDF decks plus Markdown/TXT material, Simulator (default) or Microphone, and a slide theme. Start without a deck for Zero Deck. Open the private Conversation simulator in Presenter, click **Start simulator**, type arbitrary natural speech, choose a role/speaker/speed, then **Speak incrementally**. Timed scenarios contain only human speech; custom JSON supports overlapping speakers and revisions. No future scenario text is sent to the model.

A real model prepares candidates automatically. Wait for a rendered private preview, then Space/Right/PageDown publishes it. Left/PageUp reviews history; Up returns to mainline, L locks and S skips. Pause freezes simulator time and cancels pending requests; resume continues input. Stop clears input and jobs. A model failure keeps existing slides navigable. A configured key is not proof of provider availability.

Microphone mode additionally needs server-side `SONIOX_API_KEY` and participant consent. It uses getUserMedia/AudioWorklet through the same transcript reducer; physical microphone acceptance is deferred.

AnyPPT keeps session text and imported material in process memory only and discards them when the session ends. Audio is not persisted by AnyPPT. Soniox processes audio under the selected account's terms and retention settings; review those settings before use.

## Configuration

| Variable | Purpose | Required for |
|---|---|---|
| `SONIOX_API_KEY` | Soniox real-time STT WebSocket, server only | Live microphone transcription |
| `DEEPSEEK_API_KEY` | DeepSeek structured decision and slide generation, server only | Generated candidate pages |
| `DEEPSEEK_MODEL` | Optional model ID; defaults to `deepseek-chat` | Model selection |

Soniox's WebSocket adapter sends mono signed 16-bit PCM at 16 kHz, enables endpoint detection and speaker labels, and hints English and Chinese. The browser captures through `getUserMedia` and an `AudioWorklet`; pausing/stopping closes its tracks. A missing speech key disables live listening while keeping imported slides navigable.

For a repeatable live-microphone demo (deferred): import a text-based PDF and a short project note, open the presenter and audience windows, begin speaking about an explanation or question that benefits from a visual, wait for the private candidate, then press Space to publish it. Use “Return to mainline” to resume the PDF. Without a deck, the same flow is Zero Deck mode. Do not use live attendee audio without permission.

## Development checks

```sh
pnpm typecheck
pnpm test
pnpm build
```

With a configured `DEEPSEEK_API_KEY`, `fnox exec -- pnpm smoke:model` sends one synthetic partial transcript to the real provider. It checks structured slide generation only; it is not microphone or latency evidence.

`fnox exec -- pnpm smoke:materials` additionally pairs a synthetic audience question with a synthetic project brief and checks that the real provider returns a source-based page accepted by the evidence validator. It is not a live Q&A acceptance test.

`pnpm replay:mockdata` runs a deterministic, provider-free session replay with a fixed slide fixture. It checks schema/evidence validation, Next publishing, audience privacy, mainline recovery, and stale-candidate invalidation. It does not simulate microphone capture, call an LLM, or measure predictive latency.

Open [http://localhost:3101/demo](http://localhost:3101/demo) (or `/demo` on your dev server) to watch the mock walkthrough. Use **Play full replay** or step with **Next**. It shows the synthetic transcript, a corrected intent that invalidates the stale candidate, two presenter-approved Q&A pages, the audience projection, and recovery to mainline C. The UI is explicitly labelled as mockdata and does not call a speech or model provider.

`pnpm replay:real` sends incremental synthetic speech through the formal session WebSocket on `http://localhost:3102` (override `ANYPPT_URL`, optional `REPLAY_TEXT`). Start the app with fnox first. It records actual request/utterance/candidate timestamps and exits nonzero on provider failure. It does not automatically publish or substitute fixtures. `/demo/visuals` contains explicitly labelled renderer regression fixtures, including signed line/bar and Dagre cycles.

For the measured evaluation, run `pnpm exec tsx scripts/evaluate-real.ts` against the fnox-injected app. It sends 22 sequential synthetic inputs (20 visual-need annotations stay local to evaluation; two idle lines) and records real provider results. Use `EVALUATION_MODE=reactive EVALUATION_LIMIT=4` for the final-only comparison. These commands incur provider usage. `ANYPPT_URL=http://localhost:3104 pnpm exec tsx scripts/check-prepared.ts` generates a temporary PDF in memory and validates real Q&A, original-page retrieval, correction and mainline recovery at protocol level.
