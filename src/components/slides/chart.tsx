"use client";
import { useEffect, useRef } from "react";
import { init, use } from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import type { Slide } from "@/lib/contracts";
use([BarChart, LineChart, GridComponent, SVGRenderer]);
export function Chart({ layout, dark = false, onReady }: { layout: Extract<Slide["layout"], { type: "chart" }>; dark?: boolean; onReady?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const chart = init(ref.current, undefined, { renderer: "svg", width: ref.current.clientWidth, height: 420 });
    const ink = dark ? "#e4e4e7" : "#3f3f46";
    chart.setOption({ animation: false, grid: { left: 95, right: 40, top: 40, bottom: 65 }, xAxis: { type: "category", data: layout.labels, axisLabel: { color: ink, fontSize: 20, interval: 0, width: 120, overflow: "break" }, axisTick: { show: false } }, yAxis: { type: "value", name: layout.unit, nameTextStyle: { color: ink, fontSize: 18 }, axisLabel: { color: ink, fontSize: 18 }, splitLine: { lineStyle: { color: dark ? "#3f3f46" : "#e4e4e7" } } }, series: [{ type: layout.chart, data: layout.values, barMaxWidth: 80, lineStyle: { width: 4 }, symbolSize: 10, itemStyle: { color: dark ? "#a3bde0" : "#315b8a" }, label: { show: true, position: "top", color: ink, fontSize: 18 } }] });
    const frame = requestAnimationFrame(() => onReady?.());
    const observer = new ResizeObserver(() => chart.resize()); observer.observe(ref.current);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); chart.dispose(); };
  }, [layout, dark, onReady]);
  return <section className="echart-layout"><div ref={ref} role="img" aria-label={`${layout.chart} chart: ${layout.labels.map((label, i) => `${label} ${layout.values[i]} ${layout.unit}`).join(", ")}`} /></section>;
}
