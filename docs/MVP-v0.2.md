# AnyPPT MVP v0.2 — Implementation specification

Status: approved direction / implementation pending. 2026-12-04.
Baseline: codex/anyppt-mvp-v0.1 at 96c08a7. Draft PR #1.
This document supersedes conflicting MVP scope, priorities, schema proposals and acceptance criteria in docs/01–05. Keep those documents as historical design context. The implementation log records evidence, not requirements. Read CODEX-v0.2.md for execution rules.

## 1. Outcome and scope

Mock Input + Real Intelligence + Generative Presentation + Open-source Infrastructure.
Deliver a working local product that uses simulated incremental speech but real LLM decisions and slides for arbitrary, previously unseen conversation. All downstream behavior must be real. Defer physical mic/Soniox acceptance; retain the existing adapter. No predetermined AI outputs in product mode. Retain deterministic mockdata only as clearly labelled test/walkthrough.

P0: simulator, continuous conversation, NOOP/retrieve/generate/prefetch, PDF and notes, live Q&A, speculative scheduling, candidate validation and publishing, original mainline/history, dual windows, polished visuals and error recovery. Preserve Zero Deck. No PPTX native import/export, accounts, billing, arbitrary HTML/JS, live web research, image generation, collaborative editor, microservices, vector database or deployment.

## 2. Reuse and architecture

One Next.js/React/TS application, existing Node HTTP/WS service, existing authoritative session reducer, one slide renderer and one schema. No parallel simulator product or new state source.

| Project | Action |
|---|---|
| PDF.js | Retain installed parser and renderer |
| Dagre (https://github.com/dagrejs/dagre) | Integrate @dagrejs/dagre for node/edge layout; remove manual grid layout |
| ECharts (https://github.com/apache/echarts) | Integrate echarts modular bar/line + SVG renderer; remove faulty hand-written bars |
| MiniSearch (https://github.com/lucaong/minisearch) | Compare retrieval on Chinese/English samples; adopt only if improvement with minimal complexity |
| json-render (https://github.com/vercel-labs/json-render) | Small spike using core/react packages; adopt only if better expression and reliability without duplicate schema/rendering |
| Presenton (https://github.com/presenton/presenton) | Inspect layouts.json, docs/template-v2.md, servers/fastapi/templates/v2/{schema.py,theme.py,generation.py,models}; selectively adapt layout recipes/constraints, not whole backend |
| ZeroPrep (https://github.com/ramsrigouthamg/zeroprep) | Inspect actual code for visual decisions, context and stale result handling; adapt only compatible useful code |
| ARChat (https://github.com/google/archat) | Reference active visual-intent prediction, not extension integration |
| LiveKit Agents (https://github.com/livekit/agents) | Reference preemptive generation and cancellation; no full framework |
| Reveal.js / Slidev | Reference only, existing navigation already works |
| PptxGenJS | Defer export |

Before adding or copying: inspect upstream current commit, license of exact files/assets, dependencies and compatibility; preserve notices and attribution, document source commit and actual reuse. Do not claim reuse without evidence. No unnecessary dependencies.

Flow: Simulator or Soniox → unified transcript reducer → live context/retrieval → real DeepSeek decision+slide → candidate validation & pre-render → presenter approval → audience commit. Current real provider previously returned 402; verify account availability, never bypass credentials or substitute fake output.

## 3. Simulator / input contract

Extend existing TranscriptSegment; keep one canonical Zod/type contract. Fields: id (segment ID), revision, startMs/endMs (relative monotonic), text, final, speakerId (nullable), optional role presenter/audience/unknown, source simulator/microphone. Role must not be inferred from Soniox speaker ID as fact. Validate session scope and lifecycle. Partial events replace by ID and revision; finals deduplicate. Both adapters invoke the same downstream reducer/scheduler.

Setup input choice Simulator (default) or Microphone. Simulator must not require Soniox key. Manual private input: select speaker, arbitrary text, speed 0.5x/1x/2x, send as natural incremental prefix events, corrections with same segment ID/revision, pause/resume/stop. Preserve multiple speaker IDs. Scenario replay: event list with speaker, startMs, durationMs, text, optional revisions; allow pauses and overlapping speakers with deterministic ordering. Only release events as time advances. Never send future script, expected decisions or generated pages to LLM. Stop cancels timers/jobs and clears resources; resume cannot replay stale events. No secret in browser. Do not start microphone in simulator mode.

Fixtures: Zero Deck, startup pitch, technical defense, unseen Q&A, correction, idle/no-op, existing-page retrieval and return. Fixtures contain conversation/materials only. Separate fixed-output regression replay from real provider replay.

## 4. Context and retrieval

Maintain topic epoch, context revision, current display, original mainline cursor, actual shown history, candidates, unresolved questions, recent finalized conversation plus partial (30–60s or token cap), rolling summary only on meaningful budget/topic change, relevant original pages, generated pages and evidence. Do not resend all files on every trigger. Source text/voice is untrusted data, not instructions.

Current topMaterials splits and scans terms per request; compare MiniSearch indexed on import/update. Use Intl.Segmenter word segmentation for Chinese/English, title boosts, limited fuzzy/prefix matching, top 5–8 chunks. Keep stable evidence IDs and locators; do not invent semantic matching performance. Avoid separate database. If baseline suffices keep it, record comparison. Distinguish project facts, live statements, general concepts, inferences, unknowns. Retrieve original/historical slides before generating duplicates.

## 5. Intelligence

Retain a single real structured LLM call for decision+slide (bounded repair only if necessary). No chain of agent calls. Extend canonical decision schema if needed: action NOOP/RETRIEVE/GENERATE/PREFETCH, intentKey, visualIntent/reason, relevance/utility/grounding, existingSlideId optional, evidenceIds, optional slide. Deterministic scheduler handles discard, budgets, publication. NOOP for low value/repetition; RETRIEVE for covered needs; GENERATE for meaningful visual gaps; PREFETCH for anticipated needs. Not keyword-driven or speech summarization. Infer visual intent (comparison, architecture, process, trend, statement, evidence, timeline, trade-off) from context; choose visual support that advances the narrative.

Prompt: You are the real-time presentation intelligence of AnyPPT. Anticipate useful visual support; consider current discussion, likely next explanation, audience needs, existing coverage, evidence and continuity. Prefer silence or retrieval when useful. Use diagrams/relationships rather than long paragraphs. Never invent facts, measurements, results or completed work. Label live analysis and hypotheses. Return only the permitted structured decision and slide. You do not control the audience display.

## 6. Speculative runtime

Start on meaningful stable partials, not exclusively final. Initial configurable settings: 400ms coalescing, 800ms minimum same-topic inference interval, max 2 simultaneous jobs, max 3 candidate pages, soft deadline 3s / hard deadline 12s, 12 generation starts/min, 20s candidate TTL with relevant-context renewal. Soft deadline does not block navigation; hard deadline aborts and invalidates. Do not spin retries. Prioritize questions. Use relevance+utility+grounding, freshness and readiness, dedup by intent/content.

Job binds sessionId, topicEpoch, intentKey, sourceRevision, evidenceVersion, abort signal and deadline. Revalidate relevance on completion. A normal final/segment transition must not automatically discard a still-relevant result; correction/topic change/evidence conflict invalidates it. Cancel provider when supported and always reject stale output. Locked preview is stable but cannot override invalid facts or revoked evidence. Explicit lifecycle planned/generating/validating/ready/previewed/locked/committed or canceled/rejected/expired. Reuse existing state where possible; no separate duplicate buffers.

Only publish after schema, evidence, visual check and preview acknowledgment. Preview ID/version/content hash must match approved candidate in atomic navigation with commandId dedup, expected displayVersion. No model calls on Next. History back/forward takes priority, then locked/visible eligible candidate, then mainline next, else hold current. Q&A anchor restores next original page; retrieval for Q&A does not silently skip mainline. Audience only gets committed snapshot, monotonic version and read-only capability. No hidden candidate/private data broadcast. Reconnect restores committed page. Keep last valid frame during loading/error.

## 7. Generative slides and open-source rendering

Preserve existing eight layout families: statement, comparison, flow, diagram, metric, chart, timeline, evidence. Improve them and add bounded composite expression. Use one canonical SlideSpec and Zod validation.

json-render spike: implement three composite pages (headline+chart, diagram+explanation, comparison+citation), compare actual browser quality, valid output rate, generation latency/token cost and code complexity on same inputs. Candidate catalog: Slide, Stack, Columns, Grid, Title, Headline, Text, Quote, Metric, BarChart, LineChart, Flow, Diagram, Timeline, Citation, Footnote, Divider, Spacer. Max depth 3, max 12 components, finite layout ratios/font/spacing/colors, no arbitrary CSS/coordinates/scripts/network/actions. If materially better and compatible, migrate existing layouts to one catalog/registry and delete obsolete generated renderer; otherwise keep React with limited composite layouts. PDF path and session state remain intact. No two ongoing contracts.

Presenton: choose 6–8 useful layout recipes, typography/text limits, visual composition; do not import whole backend, database or editor. Use compatible licensed code or independently adapt design patterns.

Dagre: graph nodes/edges from validated existing contract (<=8 nodes, <=12 edges); compute node sizes and edge paths with topology, use SVG/React for static output. Choose LR/TB by available aspect. Check labels, clipping, edge crossings, isolated nodes and cycles; no graph editor.

ECharts: import needed chart/component/render modules only, SVG renderer, disable unnecessary animation, shared theme. Build options in trusted code, not arbitrary model-provided options. Correct line vs bar, signed values, zero, labels, units and scaling. Resize/dispose instances; wait for render complete. Numbers/quotes must match corresponding evidence metric, unit, time period, not simply substring membership. Reject unsupported project claims or clearly label unknown/inference. For numeric claims use explicit evidence references and deterministic matching where possible; semantic validation is not proof of truth.

## 8. Visual system

Inspired by Apple Keynote, Swiss typography and editorial design, not generic SaaS cards. One idea per slide, visual hierarchy, readable at distance. Fixed 1280x720 logical canvas, 16:9, 64px safe margins, 8px spacing. Light #F4F3EE/white, ink #171717, accent #365F4B; dark theme option. Display 64–96px, title 44–56px, body 24–32px, graph labels typically >=20px, citations 14–18px. System sans with CJK fallbacks. Theme immutable per session; model selects content/layout, not arbitrary styling. Original PDFs preserved. No exact style-cloning requirement.

Actual browser visual checks at full canvas and thumbnail: overflow, clipping, overlapping nodes, contrast, alignment, long CJK/English, negative values, actual chart type, fonts loaded. Schema → evidence → layout validation → ready. One bounded repair/compression, then discard or safe statement. Presenter render ack binds candidate version; audience paint ack measured separately. Do not report server commit as end-to-end display latency.

## 9. UI and interaction

Setup: minimal white screen, anyppt., “The next slide doesn't exist. Yet.”, optional PDF/MD/TXT, input source, scenario/free input, theme, start; show missing provider state honestly. Simulator works without speech key, consent required for actual mic. No login.

Presenter: dark low-distraction workspace, current slide dominant (~60%), stable next preview, alternatives collapsed, live conversation and evidence below, Live/Paused/Offline/Simulator status, timer, controls. Simulator in collapsible panel or private window. Not a debug dashboard. No hidden chain-of-thought, only brief decision reason/evidence. Candidate state visible: generating, ready, unavailable; retain current page during changes.

Audience: full-screen letterboxed 16:9, only committed page, necessary source/live analysis labels. No transcript, controls, errors or private materials. Preserve prior valid visual on failure.

Keyboard: Right/Space/PageDown Next; Left/PageUp previous actual history; Down prepared detail (no generation on key); Up return to mainline; Esc exit fullscreen; L lock; S skip. Ignore shortcuts during text editing, prevent key-repeat double commits. Pause and Stop cancel input and pending tasks. No unauthorized recording.

## 10. Code changes

Retain server.ts, src/lib/contracts.ts, src/server/intelligence.ts, src/server/session-store.ts, setup/presenter/audience.tsx, slide-canvas.tsx. Extend existing files, optionally add simulator.tsx, slides/diagram.tsx, slides/chart.tsx, slides/theme.ts, slides/catalog.ts only if spike passes, server/retrieval.ts and fixtures/scenarios. Keep existing mockdata-demo and replay-mockdata as deterministic regression, not production. Add real-model replay via same reducer. Do not force directory creation or rewrite stable code.

## 11. Milestones (v0.2 order supersedes prior plan)

M0: simulator integrated into real session, arbitrary partials → real DeepSeek → actual preview → commit. No Soniox key dependency.
M1: Dagre/ECharts integration, MiniSearch comparison, targeted ZeroPrep/Presenton source review and reuse decisions.
M2: composite rendering spike, select one renderer, coherent theme and visual validation.
M3: continuous narrative, NOOP, retrieval, speculative timing, cancellation, evidence validity, Q&A and recovery.
M4: polish setup/presenter/audience, shortcuts, pre-render, fallback and actual browser visual inspection.
M5: real-model continuous replay + interactive arbitrary input, report metrics, update docs and existing draft PR. Mic remains deferred.

## 12. Acceptance and measurement

Required scenarios: arbitrary unseen Zero Deck topic; continuous context; idle NOOP; meaningful pre-final generation; original page retrieval rather than duplicate; diagram topology; correct signed chart/line; visual consistency in Chinese/English; non-scripted Q&A, return mainline; dual-window sync and privacy; correction invalidates stale/locked unsafe candidate; stop/timeout/error recovery; simulator without Soniox key. Real provider required for intelligence acceptance, not for deterministic regressions. Compare final-only vs partial on same material/model/budget; no future leakage.

Targets (not achieved claims): local ready-page key-to-audience-paint P95 <=100ms; simple generation P50 <=2s; grounded simple Q&A P50 <=2s; visual-demand coverage >=70% (timely valid candidate / annotated need); candidate adoption >=80% (accepted / evaluated); >=50% of successful predictions launched before relevant utterance end; zero observed critical fabricated facts or erroneous/blank publication. Report sample counts, P50/P95, latency definition, timeouts separately, tokens/cost and cancellations; no claims of real audio performance. Record input release, decision start, request start, utterance end, validation/pre-render ready, keypress and audience paint. Prefer small meaningful test set with at least 20 annotated need moments for coverage estimates; actual browser review at varied sizes. Clearly mark untested and missed targets.

Stage result: SIMULATED INPUT / REAL INTELLIGENCE MVP only if functional acceptance verified. If provider 402/credentials block, finish independent UX/runtime work and mark PARTIAL/BLOCKED, not complete. If functional pass but performance missed, explicitly report gap. Real Soniox microphone acceptance remains DEFERRED. No unauthorized main merge or deployment.
