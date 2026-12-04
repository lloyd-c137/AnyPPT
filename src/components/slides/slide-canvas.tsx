"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Diagram } from "./diagram";
const Chart = dynamic(() => import("./chart").then((module) => module.Chart), { ssr: false });
import type { OriginalSlide, Slide } from "@/lib/contracts";

const pdfCache = new Map<string, Promise<import("pdfjs-dist").PDFDocumentProxy>>();

export function SlideCanvas({ slide, sessionId, token, tone = "light", renderVersion, onRendered, onRenderError }: { slide: Slide | OriginalSlide | null; sessionId?: string; token?: string; tone?: "light" | "dark"; renderVersion?: number; onRendered?: (version: number, renderMs: number) => void; onRenderError?: () => void }) {
  const [size, setSize] = useState({ width: 1280, height: 720 });
  const [pdfError, setPdfError] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const renderStartRef = useRef(0);
  const onRenderedRef = useRef(onRendered);
  const onRenderErrorRef = useRef(onRenderError);
  onRenderErrorRef.current = onRenderError;

  const validateRender = useCallback(() => {
    const holder = holderRef.current;
    if (!holder) return false;
    const overflow = [...holder.querySelectorAll<HTMLElement>("h1,h2,p,li,.graph-label,.slide-supporting-text")].some((node) => node.scrollHeight > node.clientHeight + 4 || node.scrollWidth > node.clientWidth + 2);
    if (overflow) onRenderErrorRef.current?.();
    return !overflow;
  }, []);
  const chartReady = useCallback(() => {
    if (!validateRender()) return;
    if (renderVersion !== undefined) onRenderedRef.current?.(renderVersion, performance.now() - renderStartRef.current);
  }, [renderVersion, validateRender]);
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
    let renderTask: import("pdfjs-dist").RenderTask | undefined;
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
      const buffer = document.createElement("canvas");
      buffer.width = 1280;
      buffer.height = 720;
      const context = buffer.getContext("2d");
      if (!context) return;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      const x = (1280 - viewport.width) / 2;
      const y = (720 - viewport.height) / 2;
      renderTask = page.render({ canvasContext: context, canvas: buffer, viewport, transform: [1, 0, 0, 1, x, y] });
      await renderTask.promise;
      if (!live || canvasRef.current !== canvas) return;
      canvas.width = 1280;
      canvas.height = 720;
      canvas.getContext("2d")?.drawImage(buffer, 0, 0);
      requestAnimationFrame(() => {
        if (live && renderVersion !== undefined) onRenderedRef.current?.(renderVersion, performance.now() - renderStartRef.current);
      });
    })().catch((error) => { if (live) setPdfError(error instanceof Error ? error.message : "PDF rendering failed."); });
    return () => { live = false; renderTask?.cancel(); };
  }, [slide, sessionId, token, renderVersion]);

  useEffect(() => {
    if (!slide || ("kind" in slide && slide.kind === "original") || renderVersion === undefined) return;
    renderStartRef.current = performance.now();
    if (!("kind" in slide) && slide.layout.type === "chart") return;
    const first = requestAnimationFrame(() => {
      requestAnimationFrame(() => { if (validateRender()) onRenderedRef.current?.(renderVersion, performance.now() - renderStartRef.current); });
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
      <article className={`slide-content layout-${layout.type} ${generated.supportingText ? "has-supporting-text" : ""}`} style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
        {layout.type !== "statement" && <header className="slide-heading"><h1>{generated.title}</h1></header>}
        {layout.type === "statement" && <section className="statement-layout"><h1>{layout.headline}</h1>{layout.subline && <p>{layout.subline}</p>}</section>}
        {layout.type === "comparison" && <section className="comparison-layout">{layout.columns.map((column) => <div className="compare-column" key={column.label}><h2>{column.label}</h2><ul>{column.items.map((item) => <li key={item}>{item}</li>)}</ul></div>)}</section>}
        {layout.type === "flow" && <section className="flow-layout">{layout.steps.map((step, index) => <div className="flow-step" key={`${step.label}-${index}`}><span className="step-no">0{index + 1}</span><strong>{step.label}</strong>{step.detail && <p>{step.detail}</p>}{index < layout.steps.length - 1 && <span className="step-arrow">→</span>}</div>)}</section>}
        {layout.type === "diagram" && <Diagram layout={layout} />}
        {layout.type === "metric" && <section className="metric-layout"><strong>{layout.value.toLocaleString()}<small>{layout.unit}</small></strong><p>{layout.label}</p></section>}
        {layout.type === "chart" && <Chart layout={layout} dark={tone === "dark"} onReady={chartReady} />}
        {layout.type === "timeline" && <section className="timeline-layout">{layout.events.map((event, index) => <div className="timeline-event" key={`${event.date}-${index}`}><span>{event.date}</span><strong>{event.label}</strong>{event.detail && <p>{event.detail}</p>}</div>)}</section>}
        {layout.type === "evidence" && <section className="evidence-layout"><blockquote>“{layout.quote}”</blockquote><span>{generated.evidence.find((item) => item.id === layout.evidenceId)?.label ?? "Session material"}</span></section>}
        {generated.supportingText && <aside className="slide-supporting-text">{generated.supportingText}</aside>}
        <footer className="slide-footer"><span>{generated.disclosure === "live_analysis" ? "Live analysis" : generated.disclosure === "hypothesis" ? "Hypothesis · not verified" : generated.disclosure === "general" ? "General concept" : "Source-based"}</span>{generated.evidence.length > 0 && <span>{generated.evidence.length} source{generated.evidence.length === 1 ? "" : "s"}</span>}</footer>
      </article>
    </div>
  );
}
