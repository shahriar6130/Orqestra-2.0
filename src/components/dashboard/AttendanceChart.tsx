"use client";
// Attendance over the last working days: a smooth line that draws itself, with a hover
// readout. The line is the share of staff who checked in; the tooltip adds the late count.
import { useId, useMemo, useState } from "react";

type Point = { label: string; full: string; present: number; late: number; pct: number };

const W = 640;
const H = 300;
const PAD = { l: 69, r: 14, t: 20, b: 42 };

export function AttendanceChart({ series }: { series: Point[] }) {
  const gid = useId();
  const [active, setActive] = useState<number | null>(null);
  const n = series.length;
  const step = (W - PAD.l - PAD.r) / Math.max(1, n - 1);
  const x = (i: number) => PAD.l + i * step;
  const y = (pct: number) => PAD.t + ((100 - pct) / 100) * (H - PAD.t - PAD.b);

  const { has, line, area } = useMemo(() => {
    const hasData = series.some((s) => s.present > 0);
    const pts = series.map((s, i) => [
      PAD.l + (series.length <= 1 ? 0 : (i * (W - PAD.l - PAD.r)) / (series.length - 1)),
      PAD.t + ((100 - s.pct) / 100) * (H - PAD.t - PAD.b),
    ] as const);
    const linePath = pts.length
      ? pts.reduce((d, [px, py], i) => {
          if (i === 0) return `M${px},${py}`;
          const [qx, qy] = pts[i - 1];
          const mx = (qx + px) / 2;
          return `${d} C${mx},${qy} ${mx},${py} ${px},${py}`;
        }, "")
      : "";
    const areaPath = pts.length ? `${linePath} L${pts[pts.length - 1][0]},${H - PAD.b} L${pts[0][0]},${H - PAD.b} Z` : "";
    return { has: hasData, line: linePath, area: areaPath };
  }, [series]);
  const a = active !== null ? series[active] : null;

  return (
    <div className="attendance-chart relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="group" aria-label="Attendance for the last working days">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 50, 100].map((g) => (
          <g key={g}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(g)} y2={y(g)} stroke="var(--color-line)" strokeDasharray={g === 0 ? undefined : "3 5"} />
            <text x={PAD.l - 8} y={y(g) + 4} textAnchor="end" fontSize="13" fill="var(--color-muted)">
              {g}%
            </text>
          </g>
        ))}

        {series.map((s, i) => (
          <text className={i % 3 === 0 || i === n - 1 ? undefined : "attendance-extra-date"} key={s.label} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="13" fill={active === i ? "var(--color-ink)" : "var(--color-muted)"}>
            {s.label}
          </text>
        ))}

        {has ? (
          <>
            <path d={area} fill={`url(#${gid})`} className="chart-area" />
            <path d={line} fill="none" stroke="var(--color-brand)" strokeWidth="2.5" strokeLinecap="round" pathLength={1} className="chart-line" />
          </>
        ) : null}

        {active !== null && has ? (
          <g>
            <line x1={x(active)} x2={x(active)} y1={PAD.t} y2={H - PAD.b} stroke="var(--color-brand)" strokeOpacity="0.3" />
            <circle cx={x(active)} cy={y(series[active].pct)} r="5" fill="var(--color-surface)" stroke="var(--color-brand)" strokeWidth="2.5" />
          </g>
        ) : null}

        {series.map((_, i) => (
          <rect
            key={i}
            x={Math.max(PAD.l, x(i) - step / 2)}
            y={PAD.t}
            width={n > 1 && (i === 0 || i === n - 1) ? step / 2 : step}
            height={H - PAD.t - PAD.b}
            fill="transparent"
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            tabIndex={0}
            role="img"
            aria-label={`${series[i].full}: ${series[i].present} present, ${series[i].late} late`}
          />
        ))}
      </svg>

      {!has ? (
        <p className="absolute inset-0 flex items-center justify-center pb-6 text-[14px] text-muted">No check-ins yet</p>
      ) : null}

      {a && has ? (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-control border border-line bg-surface px-3 py-2 text-[13px] shadow-float"
          style={{ left: `${Math.min(86, Math.max(14, (x(active!) / W) * 100))}%`, top: `calc(${(y(a.pct) / H) * 100}% + 18px)` }}
        >
          <p className="font-medium text-ink">{a.full}</p>
          <p className="mt-0.5 text-muted">
            {a.present} present · {a.late} late · {a.pct}%
          </p>
        </div>
      ) : null}
    </div>
  );
}
