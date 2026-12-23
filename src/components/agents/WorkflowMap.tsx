"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Clock3, Database, GitBranch, Gauge, Inbox, CircleStop, Minus, Plus, Scan, Workflow } from "lucide-react";
import { agentText } from "@/lib/agent-text";
import type { workflowSteps } from "@/server/agents/render-spec";

type Entry = { id: string; label: string; steps: ReturnType<typeof workflowSteps>; run: string | null };
const width = 940;
const colors = ["#9060db", "#3484cf", "#db8a22", "#db597b", "#129e87", "#8090a4"];

export function WorkflowMap({ workflows, locale }: { workflows: Entry[]; locale: string }) {
  const tr = (s: string) => agentText(locale, s);
  const [id, select] = useState(workflows[0].id);
  const [selected, inspect] = useState(0);
  const [zoom, scale] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const entry = workflows.find(item => item.id === id) ?? workflows[0];
  const s = entry.steps;
  const nodes = s ? [
    { icon: Clock3, title: tr("Schedule"), text: s.schedule, details: [s.trigger] },
    { icon: Database, title: tr("Records"), text: s.source, details: [s.source, ...(s.departments.length ? [`${tr("Departments")}: ${s.departments.join(", ")}`] : [])] },
    { icon: GitBranch, title: tr("Conditions"), text: s.filters.length ? `${tr("Match all")} · ${s.filters.length}` : tr("All records"), details: s.filters.length ? s.filters : [tr("No additional conditions apply")] },
    { icon: Gauge, title: tr("Limits"), text: s.limits, details: [s.limits, tr("Skip records already proposed by this version today.")] },
    { icon: Inbox, title: tr("Creates"), text: s.creates, details: s.output },
    { icon: CircleStop, title: tr("No match"), text: tr("Skip record"), details: [tr("No proposal is created for this record.")] },
  ] : [];
  const current = nodes[selected];
  function changeZoom(next: number) {
    const el = viewport.current;
    if (!el) return;
    const ratio = next / zoom;
    const left = (el.scrollLeft + el.clientWidth / 2) * ratio - el.clientWidth / 2;
    scale(next);
    requestAnimationFrame(() => el.scrollTo(Math.max(0, left), 0));
  }
  const controls = [
    { name: "Zoom out", icon: Minus, next: Math.max(.3, zoom - .15), disabled: zoom <= .3 },
    { name: "Zoom in", icon: Plus, next: Math.min(1.8, zoom + .15), disabled: zoom >= 1.8 },
    { name: "Fit workflow", icon: Scan, next: null },
  ];
  return <section aria-label={tr("Workflow map")} className="min-w-0 overflow-hidden rounded-card border border-line bg-surface text-ink">
    <div className="flex flex-wrap items-center gap-3 p-4">
      <h2 className="flex items-center gap-2 font-semibold"><Workflow size={19} className="text-brand-strong" />{tr("Workflow map")}</h2>
      <select aria-label={tr("Agent")} value={entry.id} onChange={e => {
        select(e.target.value); inspect(0); viewport.current?.scrollTo(0, 0);
      }} className="min-w-0 max-w-full rounded-control border border-line bg-surface px-3 py-2 text-sm">
        {workflows.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
      <div className="ml-auto flex items-center gap-1">
        <span className="mr-2 text-xs tabular-nums text-muted">{Math.round(zoom * 100)}%</span>
        {controls.map(c => <button type="button" data-no-swap key={c.name} aria-label={tr(c.name)} title={tr(c.name)} disabled={c.disabled} onClick={() => changeZoom(c.next ?? Math.min(1, (viewport.current?.clientWidth ?? width) / width))}
          className="grid size-9 place-items-center rounded-control border border-line hover:text-brand-strong disabled:opacity-40"><c.icon size={16}/></button>)}
      </div>
    </div>
    {s && current ? <>
      <div ref={viewport} className="cursor-grab touch-auto overflow-auto border-y border-line active:cursor-grabbing"
        style={{ backgroundImage: "radial-gradient(var(--color-line, #abb4bf) 1px, transparent 1px)", backgroundSize: "16px 16px", maxHeight: 410 }}
        onPointerDown={e => {
          if (e.pointerType === "touch" || e.button !== 0 || (e.target as Element).closest("button")) return;
          const el = e.currentTarget;
          drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
          el.setPointerCapture(e.pointerId);
        }} onLostPointerCapture={() => { drag.current = null; }} onPointerMove={e => {
          const d = drag.current;
          if (d && e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.scrollTo(d.left + d.x - e.clientX, d.top + d.y - e.clientY);
        }}>
        <div className="relative mx-auto overflow-hidden" style={{ width: width * zoom, height: (s.filters.length ? 314 : 176) * zoom }}>
          <div className="absolute origin-top-left select-none" style={{ width, transform: `scale(${zoom})` }}>
            <svg aria-hidden width={width} height="314" className="absolute text-muted" fill="none" stroke="currentColor" strokeWidth="1.7">
              {[174,360,546,732].map(x => <path key={x} d={`M${x} 88h34m-6 -5l6 5 -6 5`} />)}
              {s.filters.length > 0 && <path strokeDasharray="5 3" d="M470 149v99q0 6 6 6h104m-6 -5l6 5 -6 5"/>}
            </svg>
            {nodes.slice(0, s.filters.length ? 6 : 5).map((node,i) => <button key={node.title} type="button" data-no-swap aria-pressed={selected === i}
              onClick={() => inspect(i)} className="absolute flex w-[152px] flex-col items-start gap-1 rounded-2xl border bg-surface p-3 text-left shadow-sm transition-shadow hover:shadow-md focus-visible:outline-2"
              style={{ left: 22 + (i === 5 ? 3 : i) * 186, top: i === 5 ? 204 : 27, height: i === 5 ? 100 : 122, borderColor: colors[i], boxShadow: selected === i ? `0 0 0 4px ${colors[i]}40` : undefined }}>
              <span className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: colors[i]+"21", color: colors[i] }}><node.icon size={19}/></span>
              <strong className="text-sm">{node.title}</strong><span className="line-clamp-3 text-xs leading-[15px] text-muted">{node.text}</span>
            </button>)}
          </div>
        </div>
      </div>
      <div className="grid gap-4 p-4 text-sm md:grid-cols-[2fr_3fr]">
        <div className="break-words"><p>{s.job}</p>{entry.run && <p className="mt-1 text-xs text-muted">{tr("Last run")}: {entry.run}</p>}
          <Link className="mt-2 inline-block text-brand-strong underline underline-offset-4" href={`/agents/review/${entry.id}`}>{tr("View version")}</Link>
        </div>
        <div aria-live="polite" className="min-w-0 border-l-2 pl-4 [overflow-wrap:anywhere]" style={{borderColor: colors[selected]}}>
          <h3 className="font-semibold">{current.title}</h3>
          {current.details.map((line,i) => <p className="mt-1 whitespace-pre-wrap text-muted" key={i}>{line}</p>)}
        </div>
      </div>
    </> : <p className="p-4 text-danger">{tr("This version has an invalid rule.")}</p>}
  </section>;
}