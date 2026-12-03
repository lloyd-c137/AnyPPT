"use client";

import { useEffect, useRef, useState } from "react";
import type { OriginalSlide, Slide } from "@/lib/contracts";

const pdfCache = new Map<string, Promise<import("pdfjs-dist").PDFDocumentProxy>>();

export function SlideCanvas({ slide, sessionId, token, tone = "light", renderVersion, onRendered }: { slide: Slide | OriginalSlide | null; sessionId?: string; token?: string; tone?: "light" | "dark"; renderVersion?: number; onRendered?: (version: number, renderMs: number) => void }) {
  const [size, setSize] = useState({ width: 1280, height: 720 });
  const [pdfError, setPdfError] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const renderStartRef = useRef(0);
  const onRenderedRef = useRef(onRendered);

  useEffect(() => { onRenderedRef.current = onRendered; }, [onRendered]);

  useEffect(() => {
    if (!holderRef.current) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(holderRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!slide || !("kind" in slide) || slide.kind !== "original" || !slide.documentId || !sessionId || !token || !canvasRef.current) return;
    let live = true;
    renderStartRef.current = performance.now();
    setPdfError("");
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const cacheKey = `${sessionId}:${slide.documentId}`;
      let pdfPromise = pdfCache.get(cacheKey);
      if (!pdfPromise) {
        pdfPromise = (async () => {
          const response = await fetch(`/api/sessions/${sessionId}/document/${slide.documentId}`, { headers: { Authorization: `Bearer ${token}` } });
          if (!response.ok) throw new Error("Could not load the original PDF page.");
          return pdfjs.getDocument({ data: new Uint8Array(await response.arrayBuffer()) }).promise;
        })();
        pdfCache.set(cacheKey, pdfPromise);
        pdfPromise.catch(() => pdfCache.delete(cacheKey));
      }
      const pdf = await pdfPromise;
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
      requestAnimationFrame(() => {
        if (live && renderVersion !== undefined) onRenderedRef.current?.(renderVersion, performance.now() - renderStartRef.current);
      });
    })().catch((error) => { if (live) setPdfError(error instanceof Error ? error.message : "PDF rendering failed."); });
    return () => { live = false; };
  }, [slide, sessionId, token, renderVersion]);

  useEffect(() => {
    if (!slide || ("kind" in slide && slide.kind === "original") || renderVersion === undefined) return;
    renderStartRef.current = performance.now();
    const first = requestAnimationFrame(() => {
      requestAnimationFrame(() => onRenderedRef.current?.(renderVersion, performance.now() - renderStartRef.current));
    });
    return () => cancelAnimationFrame(first);
  }, [slide, renderVersion]);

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
        {layout.type === "diagram" && (() => {
          const columns = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(layout.nodes.length))));
          const rows = Math.ceil(layout.nodes.length / columns);
          const positions = new Map(layout.nodes.map((node, index) => [node.id, { x: ((index % columns) + 0.5) * 1000 / columns, y: (Math.floor(index / columns) + 0.5) * 420 / rows }]));
          return <section className="diagram-layout" style={{ "--diagram-columns": columns, "--diagram-rows": rows } as React.CSSProperties}>
            <svg className="diagram-edges" viewBox="0 0 1000 420" preserveAspectRatio="none" aria-hidden="true"><defs><marker id="diagram-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" /></marker></defs>{layout.edges.map((edge, index) => { const from = positions.get(edge.from); const to = positions.get(edge.to); if (!from || !to) return null; const dx = to.x - from.x; const dy = to.y - from.y; const halfWidth = (1000 - 20 * (columns - 1)) / columns / 2 - 8; const halfHeight = (420 - 20 * (rows - 1)) / rows / 2 - 8; const scale = Math.min(dx ? halfWidth / Math.abs(dx) : Infinity, dy ? halfHeight / Math.abs(dy) : Infinity); const start = { x: from.x + dx * scale, y: from.y + dy * scale }; const end = { x: to.x - dx * scale, y: to.y - dy * scale }; return <g key={`${edge.from}-${edge.to}-${index}`}><line x1={start.x} y1={start.y} x2={end.x} y2={end.y} markerEnd="url(#diagram-arrow)" />{edge.label && <text x={(start.x + end.x) / 2} y={(start.y + end.y) / 2 - 8}>{edge.label}</text>}</g>; })}</svg>
            {layout.nodes.map((node, index) => <div className="diagram-node" key={node.id} style={{ gridColumn: index % columns + 1, gridRow: Math.floor(index / columns) + 1 }}><span>0{index + 1}</span><strong>{node.label}</strong></div>)}
          </section>;
        })()}
        {layout.type === "metric" && <section className="metric-layout"><strong>{layout.value.toLocaleString()}<small>{layout.unit}</small></strong><p>{layout.label}</p></section>}
        {layout.type === "chart" && <section className="chart-layout">{layout.values.map((value, index) => { const max = Math.max(...layout.values.map(Math.abs), 1); return <div className="chart-bar" key={`${layout.labels[index]}-${index}`}><div className="chart-bar-value" style={{ height: `${Math.max(7, Math.abs(value) / max * 100)}%` }} /><span>{layout.labels[index]}</span><b>{value}{layout.unit}</b></div>; })}</section>}
        {layout.type === "timeline" && <section className="timeline-layout">{layout.events.map((event, index) => <div className="timeline-event" key={`${event.date}-${index}`}><span>{event.date}</span><strong>{event.label}</strong>{event.detail && <p>{event.detail}</p>}</div>)}</section>}
        {layout.type === "evidence" && <section className="evidence-layout"><blockquote>“{layout.quote}”</blockquote><span>Source verified in session materials</span></section>}
        <footer className="slide-footer"><span>{generated.disclosure === "source_based" ? "SOURCE-BASED" : generated.disclosure === "live_analysis" ? "LIVE ANALYSIS" : generated.disclosure === "hypothesis" ? "HYPOTHESIS" : "GENERAL CONCEPT"}</span><span>{generated.evidence.length ? `${generated.evidence.length} SOURCE${generated.evidence.length === 1 ? "" : "S"}` : "NO PROJECT SOURCE"}</span></footer>
      </article>
    </div>
  );
}
