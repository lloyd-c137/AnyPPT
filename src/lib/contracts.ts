import { z } from "zod";

export const UNLOCKED_CANDIDATE_TTL_MS = 120_000;

const text = (max = 180) => z.string().trim().min(1).max(max);
const evidenceId = z.string().min(1).max(100);

export const claimSchema = z.object({
  text: text(260),
  kind: z.enum(["sourced", "live_statement", "general_concept", "inference", "unknown"]),
  evidenceIds: z.array(evidenceId).max(8),
}).strict();

const evidenceLink = z.object({
  id: evidenceId,
  label: text(140),
  excerpt: text(360),
}).strict();

const layoutSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("statement"), headline: text(120), subline: text(180).optional() }).strict(),
  z.object({ type: z.literal("comparison"), columns: z.array(z.object({ label: text(60), items: z.array(text(110)).min(1).max(4) }).strict()).length(2) }).strict(),
  z.object({ type: z.literal("flow"), steps: z.array(z.object({ label: text(70), detail: text(100).optional() }).strict()).min(2).max(5) }).strict(),
  z.object({ type: z.literal("diagram"), nodes: z.array(z.object({ id: text(30), label: text(60) }).strict()).min(2).max(8), edges: z.array(z.object({ from: text(30), to: text(30), label: text(40).optional() }).strict()).max(12) }).strict(),
  z.object({ type: z.literal("metric"), value: z.number().finite(), unit: text(24), label: text(70), evidenceId }).strict(),
  z.object({ type: z.literal("chart"), chart: z.enum(["bar", "line"]), labels: z.array(text(32)).min(2).max(12), values: z.array(z.number().finite()).min(2).max(12), unit: text(24), evidenceId }).strict(),
  z.object({ type: z.literal("timeline"), events: z.array(z.object({ date: text(36), label: text(72), detail: text(100).optional() }).strict()).min(2).max(6) }).strict(),
  z.object({ type: z.literal("evidence"), quote: text(280), evidenceId }).strict(),
]);

export const slideSchema = z.object({
  id: z.string().uuid(),
  title: text(90),
  supportingText: text(160).optional(),
  layout: layoutSchema,
  claims: z.array(claimSchema).min(1).max(8),
  evidence: z.array(evidenceLink).max(8),
  intentKey: text(100),
  disclosure: z.enum(["source_based", "live_analysis", "hypothesis", "general"]),
}).strict();

export const decisionSchema = z.object({
  action: z.enum(["NOOP", "RETRIEVE", "GENERATE", "PREFETCH"]),
  intentKey: text(100),
  reason: text(200),
  relevance: z.number().min(0).max(1),
  utility: z.number().min(0).max(1),
  grounding: z.number().min(0).max(1),
  evidenceIds: z.array(evidenceId).max(8),
  existingSlideId: z.string().optional(),
}).strict();

export const modelResultSchema = z.object({ decision: decisionSchema, slide: slideSchema.optional() }).strict();
export type Slide = z.infer<typeof slideSchema>;
export type Decision = z.infer<typeof decisionSchema>;
export type OriginalSlide = { id: string; kind: "original"; title: string; text: string; index: number; pageNumber: number; documentId: string };
type CandidateBase = { previewed?: boolean; id: string; status: "ready" | "locked"; reason: string; createdAt: number; sourceSegmentId: string; intentKey?: string; relevance?: number; utility?: number; mainlineAnchor?: number };
export type Candidate = (CandidateBase & { slide: Slide; kind: "generated" }) | (CandidateBase & { slide: OriginalSlide; kind: "original" });
export const transcriptSchema = z.object({
  id: text(160), revision: z.number().int().positive(), startMs: z.number().nonnegative(), endMs: z.number().nonnegative(), text: text(4000), final: z.boolean(), speakerId: z.string().max(80).nullable(), role: z.enum(["presenter", "audience", "unknown"]).optional(), source: z.enum(["simulator", "microphone"]).optional(),
}).strict().refine((segment) => segment.endMs >= segment.startMs, "Invalid transcript interval");
export type TranscriptSegment = z.infer<typeof transcriptSchema>;

export function validateSlideFacts(slide: Slide) {
  const evidence = new Map(slide.evidence.map((item) => [item.id, item.excerpt]));
  for (const claim of slide.claims) {
    if ((claim.kind === "sourced" || claim.kind === "live_statement") && (!claim.evidenceIds.length || claim.evidenceIds.some((id) => !evidence.has(id)))) return false;
  }
  if ((slide.layout.type === "metric" || slide.layout.type === "chart" || slide.layout.type === "evidence") && !evidence.has(slide.layout.evidenceId)) return false;
  if (slide.layout.type === "chart" && slide.layout.labels.length !== slide.layout.values.length) return false;
  if (slide.layout.type === "diagram") {
    const nodes = new Set(slide.layout.nodes.map(({ id }) => id));
    if (nodes.size !== slide.layout.nodes.length || slide.layout.edges.some(({ from, to }) => !nodes.has(from) || !nodes.has(to))) return false;
  }
  return true;
}
