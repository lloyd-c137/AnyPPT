"use client";
import { useId, useMemo } from "react";
import dagre from "@dagrejs/dagre";
import type { Slide } from "@/lib/contracts";
type Graph = Extract<Slide["layout"], { type: "diagram" }>;
export function Diagram({ layout }: { layout: Graph }) {
  const marker = useId();
  const graph = useMemo(() => {
    const g = new dagre.graphlib.Graph({ multigraph: true }).setGraph({ rankdir: layout.nodes.length > 5 ? "TB" : "LR", nodesep: 30, ranksep: 38, marginx: 18, marginy: 22 }).setDefaultEdgeLabel(() => ({}));
    layout.nodes.forEach((node) => g.setNode(node.id, { label: node.label, width: 160, height: 96 }));
    layout.edges.forEach((edge, i) => g.setEdge(edge.from, edge.to, { label: edge.label ?? "", width: edge.label ? 110 : 0, height: edge.label ? 28 : 0 }, String(i)));
    dagre.layout(g);
    return g;
  }, [layout]);
  return <section className="dagre-layout"><svg role="img" aria-label="Architecture diagram" viewBox={`0 0 ${graph.graph().width} ${graph.graph().height}`}>
    <defs><marker id={marker} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8z" className="graph-arrow" /></marker></defs>
    {graph.edges().map((edge, i) => { const data = graph.edge(edge); return <g key={i}><polyline points={data.points.map((p: { x: number; y: number }) => `${p.x},${p.y}`).join(" ")} fill="none" className="graph-line" strokeWidth="2.5" markerEnd={`url(#${marker})`} />{data.label && <text x={data.x} y={data.y} textAnchor="middle" className="graph-edge-label">{data.label}</text>}</g>; })}
    {graph.nodes().map((id) => { const node = graph.node(id); return <g key={id}><rect x={node.x - node.width / 2} y={node.y - node.height / 2} width={node.width} height={node.height} rx="5" className="graph-node" /><foreignObject x={node.x - node.width / 2 + 12} y={node.y - node.height / 2 + 8} width={node.width - 24} height={node.height - 16}><div className="graph-label">{node.label}</div></foreignObject></g>; })}
  </svg></section>;
}
