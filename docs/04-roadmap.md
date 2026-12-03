# 04 · Implementation & evaluation

## 开发原则

最快验证核心体验，避免重复造轮子与过度设计。下面为建议实施顺序，不是既有代码状态。每阶段真实跑通再扩展，保持可启动；不得仅以 mock demo 宣称实时 AI 已实现。任何凭证由开发者本地环境提供，禁止提交。安装依赖使用锁文件，检查许可证和固定兼容版本。文档与实现冲突时修订文档、记录决策，而非添加两套逻辑。

建议结构（单 repo、非 monorepo）：
```
src/app/                 setup / presenter / display
src/components/slides/   one renderer and layout catalog
src/lib/contracts/       schemas and types
src/server/session/      state reducer, navigation, candidate buffer
src/server/perception/   STT adapter, transcript reducer
src/server/intelligence/ context, retrieval, decision, generation
src/server/materials/    PDF and text ingestion
src/server/transport/    authenticated local WS/HTTP
fixtures/               synthetic/consented replay data
tests/                  critical state and integration tests
docs/
```

## M0 · 基础演示（先完成）
- 初始化 Next/React/TS，定义 schema，React 16:9 renderer、setup、presenter、audience。
- PDF + TXT/MD 导入、原始页缓存；真实双窗口切换。
- 单 session reducer、主线/历史/分支、手动注入候选仅作为显式 dev fixture。
- 验收：原始页 10 次前后翻页正确，双窗口重连 snapshot；候选插页后主线恢复；低质量 spec 拒绝；麦克风尚未接入时 UI 不宣称监听。

## M1 · 真正的实时语音 → 页面
- 使用同一段授权中英语音短录音对 STT 候选做最小 spike，选一个 provider。
- 真实麦克风、partial/final reducer、稳定前缀事件、单一结构化 LLM 调用、6–8 个布局。
- 验收：自然讲话产生真实候选，按 Next 显示；无需输入 prompt；停止后无音频与推理；密钥不进入客户端。

## M2 · 核心差异：预测与 Q&A
- 上下文窗口、资料检索、已有页复用优先、增量推理及并发上限。
- 预测候选缓冲、取消、过期、preview lock、atomic commit；未说完开始准备；问题改口时撤销。
- 实际测试 Prepared、Zero Deck、Q&A。无资料时明确标注现场假设。
- 验收：至少一次未说完时启动真实生成；至少一次候选在按键前 ready；至少一次临时问答分支后回主线；故意制造迟到结果不能发布；已有页命中不生成重复页。

## M3 · 可公开演示的 MVP
- 错误回退、预算限制、隐私控制、双窗口恢复、布局预检、端到端测量、回放评估。
- 用至少两位同意参与的人做 3 轮展示（安静、中英切换、追问/改口），报告失败样本，不藏异常。
- 发布前检查第三方服务使用条款、AI 使用许可；不自动上传真实课堂录音。
- P1 后续：PPTX 导入、PDF 导出、可选会话保存、更多布局；P2：编辑、远程投影、团队、价格体系等依需求安排。

## 验收与回放

测试只覆盖关键行为：schema、partial 覆盖、证据引用、候选失效、原子发布、主线恢复、会话清理、观众权限。加少量集成测试，避免为简单 getter 和每个样式写大量测试。实现 typecheck、lint、build 与必要测试。至少一次真实 provider + 浏览器麦克风的端到端测试；离线 fixture 只能证明逻辑，不证明外部性能。记录命令及通过/失败结果。

Replay：使用合成或知情同意的事件/音频，按原始时间输入，不提供未来对话。每个用例包含 deck、材料、音频/时间戳、允许的证据、人工标注的视觉需求窗口、可接受意图和幻灯片类型。预测必须在需求 deadline 之前生成才算命中；人工盲评候选相关性、准确性、可读性。至少 20 个标注需求时刻覆盖解释、追问、重述、纠正、资料缺失和 no-op；分别报告各场景样本数与 P50/P95，不能用小样本声称普遍性能。

| 指标 | MVP 目标（待验证） | 定义 |
|---|---|---|
| ready 翻页延迟 | P95 ≤100ms 本地目标 | 按键至观众确认绘制，含同步；独立记录 renderer 与端到端 |
| 突发资料内简单问题 | P50 ≤2s | 问题结束至候选 ready；已提前完成记 0，另报正延迟及 P95 |
| 需求覆盖率 | ≥70% | 合格且及时候选数 / 人工标注视觉需求时刻数 |
| 候选采纳率 | ≥80% | 演讲者实际采纳的主候选 / 演讲者有机会评估的主候选 |
| 预测先行比例 | ≥50% | 命中需求中，job 在需求明确结束前启动的比例 |
| 虚构项目事实 | 0 observed | 人工审计实际展示页；出现一次关键虚构即阻断公开 demo，不代表总体零风险 |
| 错误发布/空白页 | 0 observed | 故障注入期间候选误发布或观众空白 |
| 资源成本 | 实测 | 每 10 分钟 STT 时长、LLM tokens、生成数、账单估算，记录取消任务费用 |

比较三种策略：A reactive（final 后生成）、B speculative（stable partial）、C speculative + retrieval；相同素材、模型及预算。报告准确性/延迟/成本 trade-off。若 B/C 未优于 A，先修预测触发与选择，不增加花哨 UI。

## Demo 剧本

准备 5 页虚构项目 deck + 有证据的技术文档：包含架构、成本、性能待测。演讲者脱稿引出架构，按下一页展示新图；同伴问扩展性，AI 检索真实材料或提出待测方案；同伴改口问成本，旧候选失效；按键显示成本页；返回原主线。最后暂停网络，继续原始页，重连保持当前页。观众应知晓 AI 参与，不能将现场推演冒充既有研究。

## 开发交接约束

先读取 README 和 docs，若发现接口或依赖冲突，选择更小可运行方案并更新对应文档；禁止未验证 API、假造通过结果、重写成熟库能力、平行维护两套架构。完成后给出启动命令、.env.example（占位值）、真实测试结果、剩余 blocker 和可复现 demo。未经明确请求不发布线上服务。
