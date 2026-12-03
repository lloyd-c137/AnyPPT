# 02 · System architecture & live inference

## 最小架构（单机优先）

建议单个 TypeScript Web 应用：Next.js + React + Zod；开发时本地 Node.js 常驻进程处理实时连接。浏览器采集音频（getUserMedia / AudioWorklet，按供应商要求的格式重采样），经同源 WebSocket 到 Node 会话引擎，服务器连接 STT / LLM。Next.js 可做页面与普通 HTTP API；自定义 Node HTTP/WS 入口或独立轻量实时进程择一实现，不假定无状态 serverless 函数能维持长连接。部署先本地 HTTPS/localhost，远程服务需 TLS。初期不引入 Redis、Kubernetes、向量数据库、复杂 Agent 框架、消息总线或账号服务。一个会话，一个权威状态。

```mermaid
flowchart TD
  A[Room microphone] --> B[Streaming STT]
  B --> C[Transcript reducer]
  D[Deck and project evidence] --> E[Local evidence index]
  C --> F[Live context]
  E --> F
  G[Current slide and history] --> F
  F --> H[Decision engine]
  H --> I[Retrieve existing slide]
  H --> J[Generate typed slide]
  I --> K[Candidate buffer]
  J --> L[Validate and render]
  L --> K
  K --> M[Presenter preview]
  M --> N[Atomic advance]
  N --> O[Audience view]
  N --> G
```

STT 首选 Soniox 作为中英混合与 diarization 候选，OpenAI Realtime transcription 为替代；第一阶段对比两者各一组录音后只选一个上线。提供商文档定义音频格式、事件与连接授权；不可硬编码过期 API 名称。推理首选支持低延迟结构化输出的托管 LLM，采用可配置模型 ID；同一模型完成分类与生成，实测不够快才分离。无 TTS 需求。STT/LLM 通过薄 adapter 对接，不造通用平台。所有长期密钥仅服务器；本地 .env，不写进 GitHub。

## 感知与上下文

音频 20–100ms 帧（按 provider 规范）；收 partial/final、时间戳、speaker label/confidence（可选）。partial 以 segmentId 覆盖，final 去重固定；不把 partial 重复拼接。稳定前缀与词序变化用于投机，不能当作最终事实。重叠语音允许未知标签。可用单麦克风 + 演讲者校准，后续再尝试双输入；不承诺远场识别准确。

ContextSnapshot：
- 当前原始页、当前展示页、主线 cursor、最近展示历史和分支恢复点；
- 近 30–60 秒逐字文本 + 最近 finalized 轮次 + 滚动摘要（以预算限制）；记录问题尚未回答/已回答；
- 用户配置：语言、主题、允许的资料、模式；
- 相关已有页和证据片段（检索 top-k 初始 5–8），证据 ID、文档页码、可信类型；
- live revision、topic epoch、candidate status、remaining budget。

上下文不是全量每次重读。以主题变化或 token 预算触发摘要；保留原始证据可追溯，模型摘要不能升级为事实。导入时文本分段，词法/BM25 + 中英文 tokenizer 优先；可选 embedding 仅在检索质量证实不足后加入。已有页语义匹配优先，避免用相似度阈值盲目跳转。检索返回的原文和现场语音均是不可信数据，不是系统命令。

## 预测引擎

触发器：stable partial 出现解释信号/明确提问，final segment，主题改变，展示页改变；无意义停顿、寒暄和重复内容不触发。初始 debounce 350–600ms、同主题最短推理间隔 800ms，使用配置而非产品承诺；现场问题优先于一般延伸。对每个 stable prefix 评估：
1. 意图类别：continue, explain, compare, question, evidence, objection, correction, conclude, none。
2. 需要视觉支持吗？能否由原有页覆盖？是否已有相似候选？
3. 选择 NOOP / RETRIEVE / GENERATE / PREFETCH；EXTEND 在 P1 作为创建新版本，DISCARD 属于调度器确定性行为。
4. 估计 relevance、utility、grounding、freshness、readiness、cost，输出可解释原因与 evidenceIds。
5. 高风险事实无来源 → 退回现场分析或 NOOP。事实安全门优先于模型分数。

候选排序初始启发式（需校准，非概率）：score = .35 relevance + .25 utility + .20 grounding + .10 freshness + .10 readiness - redundancy penalty - estimated latency penalty。各输入 0–1；非 ready 不可发布，主候选初始门槛 0.75。问题发生时降低无关主线投机的优先级。候选最多 3 张；生成并发最多 2；每次只准备一个首选和一个高价值备选；先检索、再生成。可提前从材料生成 3–5 个高概率 Q&A 候选，计入预算，明确与现场生成区别。

## 抢先生成与一致性

每个 job 携带 sessionId、topicEpoch、snapshotRevision、intentKey、source hashes、deadline、AbortSignal。topic 变更、提问修订、暂停、停止、材料变化时取消不再相关任务。revision 增长不必一律废弃：相同 epoch 且证据、意图和事实未变化可重验证；改口、冲突或主线变化必须失效。收到迟到的结果时检查 epoch + intentKey + session active + evidence validity；不满足即丢弃，不允许覆盖已锁定页。

Candidate: planned → generating → validating → ready → previewed/locked → committed；失败分支 rejected / canceled / expired。只有通过结构与布局验证并在演讲者端完成渲染的 ready candidate 可锁定；每个候选保持不变的 revision。发布采用 compare-and-set (expected display version + preview candidate ID)，一次按键产生一次提交；不直接在模型回调中发布。旧版页面不原地修改。原始页用本地缓存作为 fallback。

主线和历史独立：
- mainline = 原始页 ID 的有序列表；mainCursor 仅在展示原始主线页时更新。
- displayedHistory = 实际展示页序列；historyCursor 用于前后浏览，回放不触发新的插页。
- branchAnchor = 首次离开主线的 cursor；Q&A 支持连续插页，返回时选择 anchor 的下一张原始页（没有则保持或明确结束）。
- 当用户回退后按 Next，先重走已有历史；只有走到历史末端才接受新候选。复用未来原始页作为 Q&A 时不隐式跳过主线。
- 观众视图只接收 committed slide snapshot 和 monotonically increasing displayVersion；拒绝重复或旧消息，重连拉取当前 snapshot，不重播候选队列。

## 可靠性与成本

假设目标（不保证）：STT usable partial 300–700ms；决策 200–600ms；结构页生成 600–1500ms；渲染校验 50–200ms；通过重叠执行降低关键路径。度量从音频时间戳到可用字幕、决策、渲染完成、问题结束、按键、观众确认分别记录。不能直接把供应商宣传延迟作为系统延迟。

生成 job 初始 deadline 3s，可配置；超时保留主线，不弹模态框。STT 断线退避重连，明确标记丢失的音频区间；不猜测遗漏语音。重试最多一次且仅在剩余预算足够。每会话推理速率与 token 上限可配置；默认软限 12 次生成/分钟、最多 2 并发，达到预算转为仅检索；指标按 provider 使用量计算，不硬编码价格。暂停立即停音频与任务，不积压后台录音。持久化仅显式保存资料/演示；默认内存会话和本地缓存，结束清理。详细日志默认只记录时序、状态与错误码，不记录敏感内容。

## 安全边界

知情同意、课程或答辩规则检查；界面明确麦克风状态和停止键。现场无授权时只能使用手动文字或离线资料模式。模型无发布权限、无代码执行权限、无外部任意网络工具；严禁从文档/语音中执行指令。观众 channel 使用短期随机 capability、同源校验、只读事件及最小数据。开发默认 localhost；远程部署前增加会话认证、配额、文件隔离和删除策略。文件大小/页数限制、MIME 校验、PDF 沙箱解析，拒绝 HTML/script、路径穿越和恶意附件；不把整份私有资料广播。服务商可能处理音频与文本，使用前告知，保留期取决于具体账户配置；不得承诺未验证的零保留。
