"use client";
import { useEffect, useRef, useState } from "react";

// Fixtures contain only human speech, never model answers or slides.
const scenarios = {
  "Technical defense": [
    { role: "presenter", text: "我们正在讨论离线优先的笔记同步。请解释本地写入、同步队列、服务器合并之间的数据流，以及断网后如何恢复。" },
    { role: "audience", text: "如果两个人离线修改同一段文字，如何对比最后写入获胜与 CRDT 的优缺点？" },
    { role: "presenter", text: "更正，我们先不讨论 CRDT，重点是如何向用户展示冲突，并保留两个版本。" },
  ],
  "Startup pitch": [
    { role: "presenter", text: "Our service helps neighborhood libraries lend equipment. Explain how a reservation moves from request to pickup to return, without inventing adoption figures." },
    { role: "audience", text: "How does this compare with managing reservations in a shared spreadsheet?" },
    { role: "presenter", text: "Thanks, let's take a short pause." },
  ],
};

type Utterance = { role: string; text: string };
export function Simulator({ active, paused, send }: { active: boolean; paused: boolean; send: (event: object) => void }) {
  const [text, setText] = useState("");
  const [role, setRole] = useState("presenter");
  const [speaker, setSpeaker] = useState("speaker-1");
  const [speed, setSpeed] = useState(1);
  const [scenario, setScenario] = useState<keyof typeof scenarios>("Technical defense");
  const [busy, setBusy] = useState(false);
  const live = useRef({ active, paused, send });
  const playback = useRef<{ queue: Utterance[]; id: string; revision: number; offset: number; start: number; current: Utterance; correction?: string } | null>(null);
  useEffect(() => { live.current = { active, paused, send }; if (!active && !paused) { playback.current = null; setBusy(false); } }, [active, paused, send]);
  useEffect(() => {
    const timer = setInterval(() => {
      const state = playback.current;
      if (!live.current.active || !state) return;
      if (state.correction) { state.current = { ...state.current, text: state.correction }; state.offset = 0; state.correction = undefined; }
      state.offset = Math.min(state.current.text.length, state.offset + 7);
      state.revision++;
      const final = state.offset === state.current.text.length;
      live.current.send({ type: "transcript.simulator", segment: { id: state.id, revision: state.revision, startMs: state.start, endMs: performance.now(), text: state.current.text.slice(0, state.offset), final, speakerId: state.queue.length ? `scenario-${state.current.role}` : speaker, role: state.current.role, source: "simulator" } });
      if (final) {
        const next = state.queue.shift();
        if (next) playback.current = { queue: state.queue, id: crypto.randomUUID(), revision: 0, offset: 0, start: performance.now(), current: next };
        else { playback.current = null; setBusy(false); }
      }
    }, 650 / speed);
    return () => clearInterval(timer);
  }, [speed, speaker]);
  function start(lines: Utterance[]) {
    playback.current = { queue: lines.slice(1), id: crypto.randomUUID(), revision: 0, offset: 0, start: performance.now(), current: lines[0] };
    setBusy(true);
  }
  return <details className="simulator-panel" open><summary>Conversation simulator <span>Private input · real AI</span></summary>
    <div className="simulator-fields"><label>Role<select value={role} onChange={(e) => setRole(e.target.value)}><option value="presenter">Presenter</option><option value="audience">Audience</option></select></label><label>Speaker<input value={speaker} maxLength={80} onChange={(e) => setSpeaker(e.target.value)} /></label><label>Speech speed<select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option></select></label></div>
    <textarea aria-label="Simulated speech" placeholder="Say anything in your own words…" value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} />
    <div className="simulator-actions"><button disabled={!active || !text.trim() || busy} onClick={() => start([{ role, text: text.trim() }])}>Speak incrementally</button><button disabled={!active || !busy || !text.trim()} onClick={() => { if (playback.current) playback.current.correction = text.trim(); }}>Correct current utterance</button></div>
    <div className="simulator-actions"><select aria-label="Scenario" value={scenario} onChange={(e) => setScenario(e.target.value as keyof typeof scenarios)}>{Object.keys(scenarios).map((name) => <option key={name}>{name}</option>)}</select><button disabled={!active || busy} onClick={() => start(scenarios[scenario])}>Replay conversation</button><small>{paused ? "Paused; resume session to continue." : busy ? "Releasing incremental speech…" : "Only released text reaches the model."}</small></div>
  </details>;
}
