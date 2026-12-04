"use client";

import { useEffect, useRef, useState } from "react";

type Device = { deviceId: string; label: string };

async function encodeFile(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 32_768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32_768));
  return { name: file.name, data: btoa(binary) };
}

export function Setup() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [micStatus, setMicStatus] = useState("Microphone not checked");
  const [theme, setTheme] = useState("light");
  const [inputSource, setInputSource] = useState<"simulator" | "microphone">("simulator");
  const [consent, setConsent] = useState(false);
  const [providers, setProviders] = useState<{ speech: boolean; generation: boolean; model: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { fetch("/api/status").then((res) => res.json()).then(setProviders).catch(() => setProviders({ speech: false, generation: false, model: "unknown" })); }, []);

  async function checkMicrophone() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      const inputs = (await navigator.mediaDevices.enumerateDevices()).filter((item) => item.kind === "audioinput").map((item, index) => ({ deviceId: item.deviceId, label: item.label || `Microphone ${index + 1}` }));
      setDevices(inputs);
      setDeviceId((current) => current || inputs[0]?.deviceId || "");
      setMicStatus(inputs.length ? `${inputs.length} microphone${inputs.length === 1 ? "" : "s"} available` : "Permission granted");
    } catch (cause) {
      setMicStatus("Microphone permission denied");
      setError(cause instanceof Error ? cause.message : "The browser could not access a microphone.");
    }
  }

  async function start() {
    if (inputSource === "microphone" && !consent) return;
    setBusy(true);
    setError("");
    const audience = window.open("about:blank", "anyppt-audience");
    let createdSession: { id: string; presenterToken: string; audienceToken: string } | null = null;
    try {
      const created = await fetch("/api/sessions", { method: "POST" });
      if (!created.ok) throw new Error("Could not create a local presentation session.");
      const session = createdSession = await created.json() as { id: string; presenterToken: string; audienceToken: string };
      if (files.length) {
        const encoded = await Promise.all(files.map(encodeFile));
        const uploaded = await fetch(`/api/sessions/${session.id}/materials`, { method: "POST", headers: { Authorization: `Bearer ${session.presenterToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ files: encoded }) });
        const result = await uploaded.json();
        if (!uploaded.ok) throw new Error(result.error || "Material import failed.");
      }
      const audienceUrl = `${location.origin}/audience/${session.id}?token=${encodeURIComponent(session.audienceToken)}`;
      if (audience) audience.location.replace(audienceUrl);
      sessionStorage.setItem(`anyppt:${session.id}:theme`, theme);
      sessionStorage.setItem(`anyppt:${session.id}:input`, inputSource);
      sessionStorage.setItem(`anyppt:${session.id}:presenter`, session.presenterToken);
      sessionStorage.setItem(`anyppt:${session.id}:audience`, session.audienceToken);
      if (deviceId) localStorage.setItem(`anyppt:${session.id}:microphone`, deviceId);
      location.assign(`/presenter/${session.id}`);
    } catch (cause) {
      audience?.close();
      if (createdSession) void fetch(`/api/sessions/${createdSession.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${createdSession.presenterToken}` } });
      setError(cause instanceof Error ? cause.message : "Could not start the session.");
      setBusy(false);
    }
  }

  return <main className="setup-shell">
    <header className="brand-row"><a className="wordmark" href="/">anyppt<span>.</span></a><div className="setup-header-actions"><a href="/demo">Watch mockdata demo ↗</a><span className="local-label">LOCAL SESSION · NO ACCOUNT</span></div></header>
    <section className="setup-hero">
      <div className="eyebrow"><span className="eyebrow-dot" /> LIVE PRESENTATION ENGINE</div>
      <h1>The next slide<br />doesn&apos;t exist. <em>Yet.</em></h1>
      <p className="setup-intro">Speak naturally. AnyPPT reads the room, anticipates what would help, and prepares a page before you need it.</p>
    </section>
    <section className="setup-panel" aria-label="Start a presentation">
      <div className="setup-section-heading"><div><span className="section-number">01</span><h2>Bring your material</h2></div><span className="optional-label">OPTIONAL</span></div>
      <div className={`upload-zone ${files.length ? "has-files" : ""}`} onClick={() => fileRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); setFiles((current) => [...current, ...Array.from(event.dataTransfer.files).filter((file) => /\.(pdf|md|txt)$/i.test(file.name))]); }}>
        <input ref={fileRef} type="file" accept=".pdf,.md,.txt,application/pdf,text/plain,text/markdown" multiple hidden onChange={(event) => setFiles((current) => [...current, ...Array.from(event.target.files ?? [])])} />
        <div className="upload-symbol">↑</div><div><strong>{files.length ? `${files.length} file${files.length === 1 ? "" : "s"} selected` : "Drop a PDF or project notes here"}</strong><p>PDF · Markdown · TXT · up to 20 MB each</p></div><button type="button" className="text-button" onClick={(event) => { event.stopPropagation(); fileRef.current?.click(); }}>Browse files</button>
      </div>
      {files.length > 0 && <ul className="file-list">{files.map((file, index) => <li key={`${file.name}-${index}`}><span>{file.name}</span><span>{(file.size / 1024 / 1024).toFixed(1)} MB</span><button aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}>×</button></li>)}</ul>}
      <div className="input-choice" role="group" aria-label="Input source"><button aria-pressed={inputSource === "simulator"} onClick={() => setInputSource("simulator")}>Simulator</button><button aria-pressed={inputSource === "microphone"} onClick={() => setInputSource("microphone")}>Microphone</button></div>
      <label className="theme-choice">Slide theme <select value={theme} onChange={(event) => setTheme(event.target.value)}><option value="light">Light</option><option value="dark">Dark</option></select></label>
      {inputSource === "simulator" && <p className="input-description">Type natural conversation privately during your presentation. Incremental simulated speech drives real AI decisions and slides.</p>}
      {inputSource === "microphone" && <><div className="setup-section-heading mic-heading"><div><span className="section-number">02</span><h2>Check your microphone</h2></div></div>
      <div className="mic-row"><div className="mic-state"><span className={`status-led ${micStatus.includes("available") || micStatus === "Permission granted" ? "ready" : ""}`} /><div><strong>{micStatus}</strong><p>Audio is not saved; transcript stays in session memory.</p></div></div>{devices.length > 0 ? <select value={deviceId} onChange={(event) => setDeviceId(event.target.value)} aria-label="Microphone">{devices.map((item) => <option value={item.deviceId} key={item.deviceId}>{item.label}</option>)}</select> : <button className="outline-button" onClick={checkMicrophone}>Check microphone</button>}</div>
      </>}<div className="provider-row"><span>LIVE SERVICES</span><div className={`provider-state ${providers?.speech ? "available" : "missing"}`}><i />Speech recognition {providers ? providers.speech ? "ready" : "needs setup" : "checking"}</div><div className={`provider-state ${providers?.generation ? "available" : "missing"}`}><i />Slide generation {providers ? providers.generation ? `${providers.model} configured (availability unverified)` : "needs setup" : "checking"}</div></div>
      {inputSource === "microphone" && <label className="consent-line"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>I have permission to use AI transcription in this room, and participants know the microphone is live.</span></label>}
      {error && <p className="inline-error" role="alert">{error}</p>}
      <button className="start-button" disabled={(inputSource === "microphone" && !consent) || busy} onClick={start}>{busy ? "Preparing your session…" : "Start presenting"}<span>↗</span></button>
      {inputSource === "microphone" && !providers?.speech && providers && <p className="configuration-note">Speech is unavailable until SONIOX_API_KEY is configured with fnox. You can still browse imported slides.</p>}
    </section>
    <footer className="setup-footer"><span>PERCEIVE · UNDERSTAND · PREDICT · PREPARE · PRESENT</span><span>Audio processing follows your provider&apos;s terms and retention settings.</span></footer>
  </main>;
}
