"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SlideCanvas } from "@/components/slides/slide-canvas";
import type { Slide } from "@/lib/contracts";

type DisplaySlide = Slide | { id: string; kind: "original"; title: string; text: string; index: number; pageNumber: number; documentId: string } | null;

export function Audience({ id, token }: { id: string; token: string }) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [slide, setSlide] = useState<DisplaySlide>(null);
  const [version, setVersion] = useState(0);
  const [status, setStatus] = useState("connecting");
  const socket = useRef<WebSocket | null>(null);
  const versionRef = useRef(0);

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const connect = () => {
      if (disposed || !token) return;
      const protocol = location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${protocol}://${location.host}/ws/session?sessionId=${id}`, `anyppt.audience.${token}`);
      socket.current = ws;
      ws.onopen = () => setStatus("connected");
      ws.onmessage = (event) => {
        let message: Record<string, unknown>;
        try { message = JSON.parse(event.data); } catch { return; }
        if (message.type === "snapshot") {
          const value = message.snapshot as { visibleSlide: DisplaySlide; displayVersion: number; theme?: "light" | "dark" };
          setTheme(value.theme ?? "light");
          show(value.visibleSlide, value.displayVersion);
        } else if (message.type === "display.committed") show(message.slide as DisplaySlide, Number(message.displayVersion));
        else if (message.type === "session.ended") setStatus("ended");
      };
      ws.onclose = () => { if (!disposed) { setStatus("reconnecting"); timer = setTimeout(connect, 800); } };
      ws.onerror = () => setStatus("reconnecting");
    };
    connect();
    return () => { disposed = true; clearTimeout(timer); socket.current?.close(); };
  }, [id, token]);

  function show(next: DisplaySlide, nextVersion: number) {
    if (nextVersion < versionRef.current) return;
    versionRef.current = nextVersion;
    setVersion(nextVersion);
    setSlide(next);
  }

  const reportRendered = useCallback((renderedVersion: number, renderMs: number) => {
    const ws = socket.current;
    if (renderedVersion === versionRef.current && ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "display.rendered", displayVersion: renderedVersion, renderMs }));
  }, []);

  async function fullscreen() {
    try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); else await document.exitFullscreen(); } catch {}
  }

  return <main className="audience-shell">
    <div className="audience-top"><span className="wordmark light">anyppt<span>.</span></span><button onClick={fullscreen}>{typeof document !== "undefined" && document.fullscreenElement ? "Exit full screen" : "Full screen ↗"}</button></div>
    <div className="audience-stage"><SlideCanvas slide={slide} tone={theme} sessionId={id} token={token} renderVersion={version} onRendered={reportRendered} /></div>
    <div className="audience-bottom"><span>{status === "connected" ? "LIVE PRESENTATION" : status.toUpperCase()}</span><span>{version ? `FRAME ${version}` : "WAITING FOR PRESENTER"}</span></div>
  </main>;
}
