"use client";
import { useEffect, useRef, useState } from "react";
import { scenarioSchema, scenarios, type Scenario } from "@/lib/simulator";

type Running = { line: Scenario[number]; id: string; revision: number; last: string; final: boolean };
export function Simulator({ active, paused, send }: { active: boolean; paused: boolean; send: (event: object) => void }) {
  const [text, setText] = useState("");
  const [role, setRole] = useState<"presenter" | "audience">("presenter");
  const [speaker, setSpeaker] = useState("speaker-1");
  const [speed, setSpeed] = useState(1);
  const [scenario, setScenario] = useState("Technical defense");
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const live = useRef({ active, paused, send, speed });
  const playback = useRef<{ elapsed: number; lines: Running[] } | null>(null);
  useEffect(() => { live.current = { active, paused, send, speed }; if (!active && !paused) { playback.current = null; setBusy(false); } }, [active, paused, send, speed]);
  useEffect(() => {
    const timer = setInterval(() => {
      const state = playback.current;
      if (!live.current.active || !state) return;
      state.elapsed += 150 * live.current.speed;
      // Stable array order gives deterministic ordering for simultaneous speakers.
      for (const item of state.lines) {
        const time = state.elapsed - item.line.startMs;
        if (time < 0 || item.final) continue;
        const corrections = item.line.revisions?.filter((revision) => revision.atMs <= time) ?? [];
        const correction = corrections[corrections.length - 1];
        const content = correction?.text ?? item.line.text;
        const progress = Math.min(1, Math.max(0, (time - (correction?.atMs ?? 0)) / Math.max(500, item.line.durationMs - (correction?.atMs ?? 0))));
        const prefix = content.slice(0, Math.max(1, Math.ceil(content.length * progress)));
        const final = time >= item.line.durationMs;
        if (prefix === item.last && !final) continue;
        item.last = prefix; item.final = final; item.revision++;
        live.current.send({ type: "transcript.simulator", segment: { id: item.id, revision: item.revision, startMs: item.line.startMs, endMs: state.elapsed, text: prefix, final, speakerId: item.line.speakerId, role: item.line.role, source: "simulator" } });
      }
      if (state.lines.every((item) => item.final)) { playback.current = null; setBusy(false); }
    }, 150);
    return () => clearInterval(timer);
  }, []);
  function start(lines: Scenario) {
    setError("");
    playback.current = { elapsed: 0, lines: lines.map((line) => ({ line, id: crypto.randomUUID(), revision: 0, last: "", final: false })) };
    setBusy(true);
  }
  function correct() {
    const state = playback.current; const current = state?.lines.find((item) => !item.final && state.elapsed >= item.line.startMs);
    if (!state || !current) return;
    const atMs = state.elapsed - current.line.startMs;
    current.line = { ...current.line, durationMs: atMs + Math.max(2000, text.length * 90), revisions: [...(current.line.revisions ?? []), { atMs, text: text.trim() }] };
  }
  return <details className="simulator-panel"><summary>Conversation simulator <span>Private input · real AI</span></summary>
    <div className="simulator-fields"><label>Role<select value={role} onChange={(e) => setRole(e.target.value as typeof role)}><option value="presenter">Presenter</option><option value="audience">Audience</option></select></label><label>Speaker<input value={speaker} maxLength={80} onChange={(e) => setSpeaker(e.target.value)} /></label><label>Speech speed<select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option></select></label></div>
    <textarea aria-label="Simulated speech" placeholder="Say anything in your own words…" value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} />
    <div className="simulator-actions"><button disabled={!active || !text.trim() || busy || !speaker.trim()} onClick={() => start([{ role, speakerId: speaker, text: text.trim(), startMs: 0, durationMs: Math.max(2000, text.length * 90) }])}>Speak incrementally</button><button disabled={!active || !busy || !text.trim()} onClick={correct}>Correct current utterance</button></div>
    <div className="simulator-actions"><select aria-label="Scenario" value={scenario} onChange={(e) => setScenario(e.target.value)}>{Object.keys(scenarios).map((name) => <option key={name}>{name}</option>)}</select><button disabled={!active || busy} onClick={() => start(scenarios[scenario])}>Replay conversation</button><small>{paused ? "Paused; resume session to continue." : busy ? "Releasing incremental speech…" : "Only released text reaches the model."}</small></div>
    <details><summary style={{fontSize:11,marginTop:12}}>Custom timed scenario</summary><textarea aria-label="Scenario JSON" placeholder='[{"role":"audience","speakerId":"a","text":"Your question","startMs":0,"durationMs":8000}]' value={custom} onChange={(e) => setCustom(e.target.value)} /><button disabled={!active || busy} onClick={() => { try { start(scenarioSchema.parse(JSON.parse(custom))); } catch { setError("Use a valid timed scenario: role, speakerId, text, startMs, durationMs, optional revisions [{atMs,text}]."); } }}>Play custom scenario</button>{error && <p role="alert">{error}</p>}</details>
  </details>;
}
