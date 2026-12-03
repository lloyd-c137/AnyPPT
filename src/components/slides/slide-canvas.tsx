"use client";

import { useEffect, useRef, useState } from "react";
import type { OriginalSlide, Slide } from "@/lib/contracts";

export function SlideCanvas({ slide, sessionId, token, tone = "light" }: { slide: Slide | OriginalSlide | null; sessionId?: string; token?: string; tone?: "light" | "dark" }) {
  const [size, setSize] = useState({ width: 1280, height: 720 });
  const [pdfError, setPdfError] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!holderRef.current) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(holderRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!slide || !("kind" in slide) || slide.kind !== "original" || !slide.documentId || !sessionId || !token || !canvasRef.current) return;
    let live = true;
    setPdfError("");
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const response = await fetch(`/api/sessions/${sessionId}/document/${slide.documentId}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Could not load the original PDF page.");
      const data = new Uint8Array(await response.arrayBuffer());
      const pdf = await pdfjs.getDocument({ data }).promise;
      const page = await pdf.getPage(slide.pageNumber ?? slide.index + 1);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(1280 / base.width, 720 / base.height);
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      if (!canvas || !live) return;
      canvas.width = 1280;
      canvas.height = 720;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      const x = (1280 - viewport.width) / 2;
      const y = (720 - viewport.height) / 2;
      await page.render({ canvasContext: context, canvas, viewport, transform: [1, 0, 0, 1, x, y] }).promise;
    })().catch((error) => { if (live) setPdfError(error instanceof Error ? error.message : "PDF rendering failed."); });
    return () => { live = false; };
  }, [slide, sessionId, token]);

  if (!slide) return <div ref={holderRef} className={`slide-empty ${tone}`}><span>Ready when you are.</span></div>;
  if ("kind" in slide && slide.kind === "original") return <div ref={holderRef} className="slide-frame original-slide"><canvas ref={canvasRef} aria-label={`Original slide ${slide.index + 1}`} />{pdfError && <p className="render-error">{pdfError}</p>}</div>;
  const generated = slide as Slide;
  const { layout } = generated;
  const scale = Math.min(size.width / 1280, size.height / 720);
  return (
    <div className={`slide-frame ${tone}`} ref={holderRef}>
      <article className="slide-content" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
        <header className="slide-heading"><span className="slide-mark">A.</span><h1>{generated.title}</h1></header>
        {layout.type === "statement" && <section className="statement-layout"><h2>{layout.headline}</h2>{layout.subline && <p>{layout.subline}</p>}</section>}
        {layout.type === "comparison" && <section className="comparison-layout">{layout.columns.map((column) => <div className="compare-column" key={column.label}><h2>{column.label}</h2><ul>{column.items.map((item) => <li key={item}>{item}</li>)}</ul></div>)}</section>}
        {layout.type === "flow" && <section className="flow-layout">{layout.steps.map((step, index) => <div className="flow-step" key={`${step.label}-${index}`}><span className="step-no">0{index + 1}</span><strong>{step.label}</strong>{step.detail && <p>{step.detail}</p>}{index < layout.steps.length - 1 && <span className="step-arrow">→</span>}</div>)}</section>}
        {layout.type === "diagram" && <section className="diagram-layout">{layout.nodes.map((node, index) => <div className="diagram-node" key={node.id}><span>0{index + 1}</span><strong>{node.label}</strong>{layout.edges.some((edge) => edge.from === node.id) && <i />}</div>)}</section>}
        {layout.type === "metric" && <section className="metric-layout"><strong>{layout.value.toLocaleString()}<small>{layout.unit}</small></strong><p>{layout.label}</p></section>}
        {layout.type === "chart" && <section className="chart-layout">{layout.values.map((value, index) => { const max = Math.max(...layout.values.map(Math.abs), 1); return <div className="chart-bar" key={`${layout.labels[index]}-${index}`}><div className="chart-bar-value" style={{ height: `${Math.max(7, Math.abs(value) / max * 100)}%` }} /><span>{layout.labels[index]}</span><b>{value}{layout.unit}</b></div>; })}</section>}
        {layout.type === "timeline" && <section className="timeline-layout">{layout.events.map((event, index) => <div className="timeline-event" key={`${event.date}-${index}`}><span>{event.date}</span><strong>{event.label}</strong>{event.detail && <p>{event.detail}</p>}</div>)}</section>}
        {layout.type === "evidence" && <section className="evidence-layout"><blockquote>“{layout.quote}”</blockquote><span>Source verified in session materials</span></section>}
        <footer className="slide-footer"><span>{generated.disclosure === "source_based" ? "SOURCE-BASED" : generated.disclosure === "live_analysis" ? "LIVE ANALYSIS" : generated.disclosure === "hypothesis" ? "HYPOTHESIS" : "GENERAL CONCEPT"}</span><span>{generated.evidence.length ? `${generated.evidence.length} SOURCE${generated.evidence.length === 1 ? "" : "S"}` : "NO PROJECT SOURCE"}</span></footer>
      </article>
    </div>
  );
}
