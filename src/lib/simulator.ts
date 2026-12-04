import { z } from "zod";
export const scenarioSchema = z.array(z.object({
  role: z.enum(["presenter", "audience", "unknown"]), speakerId: z.string().min(1).max(80), text: z.string().trim().min(1).max(4000), startMs: z.number().nonnegative(), durationMs: z.number().min(500).max(300000),
  revisions: z.array(z.object({ atMs: z.number().nonnegative(), text: z.string().min(1).max(4000) }).strict()).max(12).optional(),
}).strict()).min(1).max(50);
export type Scenario = z.infer<typeof scenarioSchema>;
export const scenarios: Record<string, Scenario> = {
  "Technical defense": [
    { role: "presenter", speakerId: "presenter", startMs: 0, durationMs: 14000, text: "我们正在讨论离线优先的笔记同步。解释本地写入、同步队列、服务器合并之间的数据流，以及断网后如何恢复。" },
    { role: "audience", speakerId: "audience-1", startMs: 12000, durationMs: 14000, text: "如果两个人离线修改同一段文字，如何对比最后写入获胜与 CRDT 的优缺点？" },
    { role: "presenter", speakerId: "presenter", startMs: 28000, durationMs: 14000, text: "我们重点讨论 CRDT 算法的具体实现。", revisions: [{ atMs: 5000, text: "更正，我们先不讨论 CRDT，重点是如何向用户展示冲突，并保留两个版本。" }] },
  ],
  "Startup pitch": [
    { role: "presenter", speakerId: "presenter", startMs: 0, durationMs: 18000, text: "Our service helps neighborhood libraries lend equipment. Explain how a reservation moves from request to pickup to return, without inventing adoption figures." },
    { role: "audience", speakerId: "audience-2", startMs: 19000, durationMs: 12000, text: "How does this compare with managing reservations in a shared spreadsheet?" },
    { role: "presenter", speakerId: "presenter", startMs: 33000, durationMs: 5000, text: "Thanks, let's take a short pause." },
  ],
};
