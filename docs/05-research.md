# 05 · Research & reuse decisions

2026-12-03 | 前期公开资料调研的索引。商业宣传不是实测结果。不要把 AnyPPT 定义为市场唯一产品。

## 直接相关案例

| 项目 | 借鉴点 | 处理 |
|---|---|---|
| [ZeroPrep](https://github.com/ramsrigouthamg/zeroprep) / [Devpost](https://devpost.com/software/zeroprep) | 实时讲话转演示、双向语音与页面生成 | P0 阅读实现、复用可独立模块；若许可证/耦合不适合则独立实现 |
| [Speaky.st](https://www.speaky.st/) | speech-driven slides、低延迟布局 | UX 与性能对标，不采用未证实宣称 |
| [Talkpitch](https://talkpitch.com/features/real-time-slides) | 流式识别、自然停顿触发 | reactive 基线 |
| [Presentation Companion](https://www.ischool.berkeley.edu/projects/2025/presentation-companion) | 演讲语义导航、Q&A、多人识别 | 已有页检索与角色处理 |
| [TalkCanvas](https://github.com/9059Rohith/TalkCanvas) | 实时音频到视觉原型 | 仅参考架构，不能视为真实线上性能验证 |

差异假设：在已有 deck、项目资料和全场上下文共同约束下，主动生成尚未明确请求的视觉材料，并在按键前安全预渲染。待用户测试验证，不以竞品未公开某能力推断其必然不存在。

## 学术研究

- [Google Visual Captions](https://research.google/blog/visual-captions-using-large-language-models-to-augment-video-conferences-with-dynamic-visuals/) / [ARChat](https://github.com/google/archat) / [CHI 2023 DOI](https://doi.org/10.1145/3544548.3581566)：实时视觉意图预测、主动推荐、私有预览。借鉴主动度和发布权限分离。
- [SlideSAVR, Adobe Research](https://research.adobe.com/publication/slidesavr-enabling-live-analysis-during-data-presentations-via-multimodal-sketching-and-voice-input/)：现场数据分析、原始资料与演示状态、动态视觉。借鉴证据约束和历史记忆。
- [LlamaPIE](https://llamapie.cs.washington.edu/) / [ACL](https://aclanthology.org/2025.findings-acl.710/)：主动式实时对话辅助。借鉴何时介入，而不是持续生成。
- [LiveKit Agents](https://docs.livekit.io/agents/) / [Latency guide](https://livekit.com/blog/understand-and-improve-agent-latency)：preemptive generation 与取消；MVP 不需要完整 RTC 会议系统，先复用机制。
- [Omi](https://github.com/BasedHardware/omi)：环境音频、上下文处理与隐私体验。

## 工程复用

| 能力 | 候选 | 决策 |
|---|---|---|
| 实时 STT | [Soniox](https://docs.soniox.com/stt), [OpenAI Realtime](https://developers.openai.com/api/docs/guides/realtime-transcription), [Deepgram](https://developers.deepgram.com/docs/endpointing) | 首版只实现 Soniox WebSocket adapter，使用 PCM16、partial/final、diarization 与中英提示；真实凭证和授权麦克风尚未验证，不集成第二供应商 |
| Realtime agent framework | [Pipecat](https://github.com/pipecat-ai/pipecat), [LiveKit](https://docs.livekit.io/agents/) | 参考音频与取消；单机架构优先，不强制框架 |
| PDF | [PDF.js](https://github.com/mozilla/pdf.js) | 使用现成解析与渲染；不自写 PDF parser |
| Presentation | [Reveal.js](https://github.com/hakimel/reveal.js), [Slidev](https://github.com/slidevjs/slidev) | 参考导航和 presenter UX；采用单一 React runtime 避免双状态 |
| Structured UI | [json-render](https://github.com/vercel-labs/json-render) | 参考组件 catalog 和 schema，首版固定小 catalog 即可 |
| AI slides | [Presenton](https://github.com/presenton/presenton) | 参考布局、导出、模板；不整个 fork 为另一款编辑器 |
| Charts | [ECharts](https://github.com/apache/echarts) | 可复用图表，不让 LLM 手写任意 JS |
| Editable PPTX | [PptxGenJS](https://github.com/gitbrent/PptxGenJS) | P2，结构化映射；非实时播放格式 |

## 依赖评估门槛

复用前检查：许可证及 attribution、活动维护、浏览器/Node 兼容、SDK API 版本、支持真实 streaming 与取消、数据传输及服务保留政策、调用费用、是否会带来第二份权威状态。只提取实际需要的能力；如果引用/复制上游代码，保留许可证和 attribution。仓库自身开源许可证尚未由所有者决定，本方案不替用户选许可证。未知或未验证项写入 spike 结果；不得将上述候选全部安装。

当前主要未知：真实教室远场音质、多人交叠的识别率、中文语义检索质量、推理 P95 和误触发率、候选采纳率、单位时间成本、PPTX 保真。以上应通过 M0–M3 逐步验证。

## MVP targeted reuse check · 2026-12-03

| Upstream | Current check | MVP decision |
|---|---|---|
| [ZeroPrep](https://github.com/ramsrigouthamg/zeroprep) | MIT; current README describes Next.js 16/React 19 with OpenAI Realtime, scene updates and optional image generation. | Reused as a product-flow reference only. AnyPPT needs Soniox diarized STT, evidence-bound slide JSON and a presenter-controlled commit path; its app stack and visual scene generation are not a drop-in module. |
| [ARChat](https://github.com/google/archat) | Apache-2.0; a Chrome extension accompanying the Visual Captions research, not a session server or slide renderer. | Borrowed the private recommendation / presenter-control concept. No source copied. |
| [json-render](https://github.com/vercel-labs/json-render) | Apache-2.0; component-catalog pattern. | A fixed eight-layout Zod union is smaller than adopting its broader generative UI framework and catalog dependencies. |
| [reveal.js](https://github.com/hakimel/reveal.js) | MIT; full presentation/navigation framework. | Not installed. A second runtime would create competing navigation state; AnyPPT uses one React slide renderer and one session reducer. |
| [Presenton](https://github.com/presenton/presenton) | Apache-2.0; full presentation generation application with server, templates, export and AI flows. | Not forked; this MVP does not need its editor/export application. |
| [PDF.js](https://github.com/mozilla/pdf.js) | Apache-2.0; Mozilla's PDF parser/renderer and npm distribution `pdfjs-dist`. | Directly reused for PDF text extraction and original-page rendering. |

The live STT API was checked against [Soniox's WebSocket reference](https://docs.soniox.com/api-reference/stt/websocket-api) and [audio format/transcription guide](https://docs.soniox.com/stt/rt/real-time-transcription): persistent WebSocket, binary audio frames, raw PCM parameters, final/provisional tokens, timestamps and optional speaker labels. The selected adapter requests `stt-rt-v6`, 16 kHz mono PCM16, diarization and endpoint detection. This confirms the contract, not a successful account-authenticated session; the local `SONIOX_API_KEY` is still missing.

DeepSeek's official [Chat Completions API](https://api-docs.deepseek.com/api/create-chat-completion/) supports JSON output mode. A live authenticated request from the configured local key returned HTTP 200 and parseable JSON. Its configured model value is intentionally not recorded here. The full slide prompt/schema call and live microphone path remain unverified until Soniox credentials are supplied.

## v0.2 source inspection and bounded experiments (2026-12-04)

Exact upstream HEADs inspected (not all are installed package commits):

| Project | Commit / files actually read | License / outcome |
|---|---|---|
| Dagre | `29db69b74d65c494aafb4364a1cef65704f67552`, `index.ts`, `lib/layout.ts` | MIT, Chris Pettitt. Installed `@dagrejs/dagre` 3.1.4. Native TS exports, graphlib topology and routed edge points replace manual grid. |
| ECharts | `34f4d927eafe251f26f63afd3aeefa30f2feba30`, `src/chart/line/LineView.ts`, official modular-import handbook | Apache-2.0. Installed 6.1.0; core + line/bar + Grid + SVG only; no arbitrary model options. |
| MiniSearch | `3d239d1c3ae7aef1bf5d8945dd7b5f0709f646f5`, `src/MiniSearch.ts` | MIT, Luca Ongaro. Installed 7.2.0 with Intl.Segmenter; four bilingual top-1 samples: original 2/4, segmented index 4/4. Small diagnostic, not general relevance accuracy. |
| Presenton | `53ffcb777719ca173d0be69d07e8d202305a2a11`, `layouts.json`, `docs/template-v2.md`, `templates/v2/{schema,theme,generation}.py` | Apache-2.0. Examined semantic theme roles, editable content constraints and table capacity safety factor. Independently adapt bounded text, fixed canvas, separate trusted geometry/content; no Python backend or layout assets copied. Existing statement/comparison/flow/diagram/metric/chart/timeline/evidence recipes retained, with optional bounded supporting text for composite slides. |
| ZeroPrep | `bd76e659b4a31d7001a663c496377fc89e9c1b07`, `app/page.tsx`, `app/api/realtime/route.ts` | MIT, Ramsri Goutham Golla. Read imageryAbortRef, requested scene sequence and isRequestedSceneCurrent guards. Adopt the compatible cancellation + completion-validity pattern, implemented independently using topic epoch and observed segment; do not copy its automatic scene publication or imagery pipeline. |
| json-render | `13ada594758b43325c5cb75bef3a3c29d16beee1`, `packages/react/src/renderer.tsx`, `examples/no-ai/lib/render/catalog.ts` | Apache-2.0. Temporary core/react 0.23.2 integration rendered Headline+Chart, Diagram+Explanation, Comparison+Evidence through defineCatalog/defineRegistry/JSONUIProvider/Renderer (3/3 static component compositions). Initial spike used wrong registry prop signature and failed; corrected to props. This does not prove actual chart quality or model reliability. Provider 402 blocks same-model latency/token/valid-output comparison. Not adopted in product: existing schema plus supportingText achieves bounded composites without a second catalog contract. |
| ARChat | `d22921e1e4e6bce77e96f3555c7bece0a5a4bd2f`, `scenes/Sound/{InteractiveImage,entity_locator}.ts` | Apache-2.0, Google LLC. Salience-based entity selection and repeated entity/text suppression inspected. Entity lookup uses external APIs and Wikipedia images; unsuitable for no-live-web scope. Use real LLM visual intent and local retrieval instead. |
| LiveKit Agents | `3e748e8f60b42a26ddc570e2f29e136052c58ecb`, `livekit-agents/livekit/agents/voice/agent_activity.py` | Apache-2.0. Inspected preemptive handle replacement, cancellation and discarded-turn continuation. Borrow lifecycle principle only, no framework dependency or copied source. |

Dependency license notices are retained in package distributions / lockfile. No source code/assets copied from the reference applications. Repro experiment scripts in `scripts/experiments/` require a disposable folder with json-render core/react 0.23.2, MiniSearch 7.2.0, React/ReactDOM and Zod; these experiment-only dependencies are not added to the app. Their output is structural/retrieval evidence, not real intelligence acceptance.
