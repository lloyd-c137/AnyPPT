# 05 · Research & reuse decisions

2026-12-03 | 前期公开资料调研的索引。以下为候选及机制参考，未克隆运行、未逐行审计、未验证实际性能与最新许可证；开发前检查仓库、当前文档和依赖。商业宣传不是实测结果。不要把 AnyPPT 定义为市场唯一产品。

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
| 实时 STT | [Soniox](https://docs.soniox.com/stt), [OpenAI Realtime](https://developers.openai.com/api/docs/guides/realtime-transcription), [Deepgram](https://developers.deepgram.com/docs/endpointing) | 用短录音对比，首版只集成一个；验证 diarization、partial、中文及成本 |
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
