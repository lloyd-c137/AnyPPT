"use client";

import { useEffect, useState } from "react";
import type { Slide } from "@/lib/contracts";
import { SlideCanvas } from "@/components/slides/slide-canvas";

const evidenceId = "demo-brief";
const evidence = [{ id: evidenceId, label: "Synthetic rollout brief", excerpt: "The rollout process has three stages: intake, validation, and release approval. Each stage must pass its checklist before work advances." }];
const rollout: Slide = {
  id: "2ef13916-1ab8-4faf-8667-b7477ad62b47", title: "A three-stage rollout",
  layout: { type: "flow", steps: [{ label: "Intake", detail: "Define scope and owner" }, { label: "Validation", detail: "Check evidence and readiness" }, { label: "Release approval", detail: "Pass the final gate" }] },
  claims: [{ text: "The rollout has 3 sequential stages.", kind: "sourced", evidenceIds: [evidenceId] }], evidence, intentKey: "rollout-process", disclosure: "source_based",
};
const gates: Slide = {
  id: "4814d8af-9416-4cec-a277-ae548c2c2378", title: "Evidence required at each gate",
  layout: { type: "comparison", columns: [{ label: "Validation", items: ["Scope matches the brief", "Evidence is attached"] }, { label: "Release approval", items: ["Checklist is complete", "An owner approves release"] }] },
  claims: [{ text: "The brief requires a checklist at every stage.", kind: "sourced", evidenceIds: [evidenceId] }], evidence, intentKey: "rollout-gates", disclosure: "source_based",
};
const approvalUnknown: Slide = {
  id: "61ad3785-9c4f-4088-9975-2d72623ce6d2", title: "Who approves the release?",
  layout: { type: "statement", headline: "The brief does not name an approver", subline: "It specifies a release approval stage, but not a person or role." },
  claims: [{ text: "The source does not identify an approver.", kind: "unknown", evidenceIds: [] }], evidence, intentKey: "release-approver", disclosure: "live_analysis",
};
const mainline: Slide[] = [
  { ...rollout, id: "e714ed4a-0ea6-47eb-8d08-3c8fb3b209e9", title: "Prepared deck · A", layout: { type: "statement", headline: "Start with a clear scope", subline: "The original presentation continues while AnyPPT listens." }, claims: [{ text: "The original mainline is preserved.", kind: "general_concept", evidenceIds: [] }], evidence: [], disclosure: "general" },
  { ...rollout, id: "8a84eb7c-9852-4919-b95a-4b97edf78ff5", title: "Prepared deck · B", layout: { type: "statement", headline: "The plan is ready to present", subline: "A, B, C remain in their original order." }, claims: [{ text: "The original mainline is preserved.", kind: "general_concept", evidenceIds: [] }], evidence: [], disclosure: "general" },
  { ...rollout, id: "42b2de15-6b3a-423b-a367-d9c340b6c63f", title: "Prepared deck · C", layout: { type: "statement", headline: "Continue the original story", subline: "Temporary Q&A pages do not replace the next mainline page." }, claims: [{ text: "The original mainline is preserved.", kind: "general_concept", evidenceIds: [] }], evidence: [], disclosure: "general" },
];

const steps = [
  { title: "Start on the original deck", transcript: "No live transcript yet.", event: "Mainline A is on stage. Prepared pages B and C remain in order.", decision: "WAIT" },
  { title: "Presenter advances to B", transcript: "No live transcript yet.", event: "The normal Next action commits page B.", decision: "NEXT → MAINLINE B" },
  { title: "A question starts in partial speech", transcript: "Could you walk us through the rollout process…", event: "The walkthrough enters the stable-partial trigger stage. Predictive timing is not measured in this replay.", decision: "GENERATE · rollout-process" },
  { title: "The speaker corrects the question", transcript: "Actually, I mean what evidence is needed at each gate?", event: "The topic changes. The earlier rollout candidate is invalidated before it can be shown.", decision: "DISCARD · stale candidate" },
  { title: "A grounded candidate is ready", transcript: "…what evidence is needed at each gate?", event: "The prepared page cites the synthetic project brief. It waits for presenter control.", decision: "READY · evidence-based" },
  { title: "Presenter presses Next", transcript: "The answer is on screen; the audience can see the gate checklist.", event: "One Next commits the prepared answer. The audience view updates to the same slide.", decision: "PUBLISH · Q&A branch" },
  { title: "A follow-up arrives", transcript: "Who approves the release?", event: "The source does not name an approver, so the second page makes the missing information explicit.", decision: "PREFETCH · mark unknown" },
  { title: "Presenter presses Next again", transcript: "The brief does not identify an approver.", event: "The second prepared page is committed with the information gap visible; no role is invented.", decision: "PUBLISH · Q&A page 2" },
  { title: "Return to the mainline", transcript: "Back to the presentation.", event: "The branch anchor returns to original page C. Mainline order is intact.", decision: "RETURN · MAINLINE C" },
];

export function MockdataDemo() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setStep((current) => {
      if (current >= steps.length - 1) { setPlaying(false); return current; }
      return current + 1;
    }), 2200);
    return () => window.clearInterval(timer);
  }, [playing]);
  const current = steps[step];
  const slide = step === 0 ? mainline[0] : step < 5 ? mainline[1] : step < 7 ? gates : step === 7 ? approvalUnknown : mainline[2];
  const candidate = step < 2 ? null : step === 2 ? "Preparing: A three-stage rollout" : step === 3 ? "Canceled: A three-stage rollout" : step < 6 ? "Ready: Evidence required at each gate" : step === 6 ? "Ready: Approver not specified" : null;

  function go(next: number) { setPlaying(false); setStep(Math.max(0, Math.min(steps.length - 1, next))); }

  return <main className="demo-shell">
    <header className="demo-header"><a className="wordmark light" href="/">anyppt<span>.</span></a><div className="demo-badge"><i /> MOCKDATA REPLAY · NO MIC · NO MODEL CALL</div><a href="/" className="demo-exit">Exit demo ↗</a></header>
    <section className="demo-intro"><div><span className="demo-overline">DEVELOPMENT WALKTHROUGH · 8 TRANSITIONS</span><h1>See the prediction<br />become a slide.</h1></div><p>This replay uses synthetic speech, a synthetic project brief, and fixed slide fixtures. It demonstrates the product flow; it does not simulate live recognition or claim real model generation or predictive timing.</p></section>
    <section className="demo-workspace">
      <div className="demo-presenter">
        <div className="demo-panel-head"><span>01 / PRESENTER VIEW</span><span>STEP {String(step + 1).padStart(2, "0")} OF {String(steps.length).padStart(2, "0")}</span></div>
        <div className="demo-stage-label"><span>NOW SHOWING</span><span>{step === 8 ? "MAINLINE C" : step >= 5 ? `Q&A BRANCH · ${step === 7 ? "PAGE 2" : "PAGE 1"}` : `MAINLINE ${step === 0 ? "A" : "B"}`}</span></div>
        <div className="demo-stage"><SlideCanvas slide={slide} tone="light" /></div>
        <div className="demo-navigation"><button onClick={() => go(step - 1)} disabled={step === 0}>← Previous</button><span>Next is always a presenter action</span><button className="demo-next" onClick={() => go(step + 1)} disabled={step === steps.length - 1}>Next <b>→</b></button></div>
        <div className="demo-transcript"><div><span className="status-led live" />SYNTHETIC LIVE TRANSCRIPT</div><p>“{current.transcript}”</p><small>speaker: unknown · segment: demo-01 · revision updates are shown as events</small></div>
      </div>
      <aside className="demo-side">
        <div className="demo-panel-head"><span>02 / PREPARATION</span><span>PRIVATE</span></div>
        <div className="demo-decision"><span>DECISION</span><strong>{current.decision}</strong><p>{current.event}</p></div>
        <div className={`demo-candidate ${candidate?.startsWith("Canceled") ? "is-canceled" : ""}`}><div><span>CANDIDATE BUFFER</span><span>LIMIT 3</span></div><strong>{candidate ?? "No active candidate"}</strong><small>{candidate?.startsWith("Ready") ? "Validated · evidence attached · awaiting presenter" : candidate?.startsWith("Canceled") ? "Stale result rejected after topic correction" : candidate?.startsWith("Preparing") ? "Predictive preparation phase · timing not measured" : "The current page stays in control"}</small></div>
        <div className="demo-source"><span>RETRIEVED EVIDENCE</span><strong>Synthetic rollout brief</strong><p>“The rollout process has three stages: intake, validation, and release approval. Each stage must pass its checklist before work advances.”</p></div>
        <div className="demo-audience"><div><span>03 / AUDIENCE VIEW</span><i>SYNCED · PUBLIC</i></div><div className="demo-audience-stage"><SlideCanvas slide={slide} tone="light" /></div><small>Only the committed slide is shown. Transcript and reasoning stay private.</small></div>
      </aside>
    </section>
    <section className="demo-controls"><div className="demo-progress" aria-label={`Replay step ${step + 1} of ${steps.length}`}>{steps.map((item, index) => <button key={item.title} aria-label={`Go to step ${index + 1}: ${item.title}`} title={item.title} className={index === step ? "active" : index < step ? "done" : ""} onClick={() => go(index)} />)}</div><div className="demo-control-buttons"><button onClick={() => go(0)}>Reset</button><button className="demo-play" onClick={() => step === steps.length - 1 ? go(0) : setPlaying((value) => !value)}>{playing ? "Pause replay" : step === steps.length - 1 ? "Replay again" : "Play full replay"} <span>{playing ? "Ⅱ" : "▶"}</span></button><span>Use Next to step through manually, or play the full sequence.</span></div></section>
  </main>;
}
