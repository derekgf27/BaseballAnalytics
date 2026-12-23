"use client";

import { useMemo, useState } from "react";
import { hasSprayLocation, type SprayPoint } from "@/lib/sprayChartFilters";

/**
 * Every ball in play at the spot it was fielded or landed, from the official play-by-play
 * (MLB chart coordinates: home plate near (125, 198), y shrinking toward center field,
 * about 2.5 ft per unit). Left field is always on the left, whatever the batter's hand.
 */

const HOME = { x: 125.42, y: 198.27 };
const FT_PER_UNIT = 2.5;
const VIEW = { x: 8, y: 18, w: 234, h: 190 };

type Kind = "1b" | "xbh" | "hr" | "out";

const KIND_LABEL: Record<Kind, string> = { "1b": "Single", xbh: "Double / triple", hr: "Home run", out: "Out" };
const KIND_ORDER: Kind[] = ["1b", "xbh", "hr", "out"];

const RESULT_LABEL: Record<string, string> = {
  single: "Single",
  double: "Double",
  triple: "Triple",
  hr: "Home run",
  out: "Out",
  foul_out: "Foul out",
  gidp: "Double play",
  sac: "Sacrifice",
  sac_fly: "Sac fly",
  sac_bunt: "Sac bunt",
  fielders_choice: "Fielder's choice",
};

const BB_LABEL: Record<string, string> = {
  ground_ball: "ground ball",
  line_drive: "line drive",
  fly_ball: "fly ball",
  infield_fly: "pop up",
};

function kindOf(result: string): Kind {
  if (result === "single") return "1b";
  if (result === "double" || result === "triple") return "xbh";
  if (result === "hr") return "hr";
  return "out";
}

/** Point on a ray from home plate at `deg` (0 = straight to center, negative = left), `ft` away. */
function fieldPoint(deg: number, ft: number) {
  const r = ft / FT_PER_UNIT;
  const a = (deg * Math.PI) / 180;
  return { x: HOME.x + r * Math.sin(a), y: HOME.y - r * Math.cos(a) };
}

function clampToView(x: number, y: number) {
  return {
    x: Math.min(VIEW.x + VIEW.w - 3, Math.max(VIEW.x + 3, x)),
    y: Math.min(VIEW.y + VIEW.h - 3, Math.max(VIEW.y + 3, y)),
  };
}

/** Marker per result: shape repeats the color so identity never rests on color alone. */
function Marker({ kind, x, y, r }: { kind: Kind; x: number; y: number; r: number }) {
  const ring = { stroke: "var(--spray-surface)", strokeWidth: 0.9 };
  if (kind === "out") {
    return <circle cx={x} cy={y} r={r * 0.85} fill="none" stroke="var(--spray-out)" strokeWidth={1} />;
  }
  if (kind === "xbh") {
    const s = r * 1.7;
    return <rect x={x - s / 2} y={y - s / 2} width={s} height={s} rx={0.4} fill="var(--spray-xbh)" {...ring} />;
  }
  if (kind === "hr") {
    const s = r * 1.35;
    return (
      <polygon points={`${x},${y - s} ${x + s},${y} ${x},${y + s} ${x - s},${y}`} fill="var(--spray-hr)" {...ring} />
    );
  }
  return <circle cx={x} cy={y} r={r} fill="var(--spray-1b)" {...ring} />;
}

function LegendSwatch({ kind }: { kind: Kind }) {
  return (
    <svg viewBox="-4 -4 8 8" className="h-3 w-3 shrink-0" aria-hidden>
      <Marker kind={kind} x={0} y={0} r={2.2} />
    </svg>
  );
}

export interface SprayLocationChartProps {
  /** Balls in play (already filtered); rows without a location are counted but not drawn. */
  data: SprayPoint[];
  compact?: boolean;
  className?: string;
}

export function SprayLocationChart({ data, compact = false, className = "" }: SprayLocationChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const points = useMemo(
    () =>
      data.filter(hasSprayLocation).map((p) => {
        const { x, y } = clampToView(p.x, p.y);
        const ft = Math.round(Math.hypot(p.x - HOME.x, p.y - HOME.y) * FT_PER_UNIT);
        return { ...p, px: x, py: y, kind: kindOf(p.result), ft };
      }),
    [data]
  );
  const counts = useMemo(() => {
    const c: Record<Kind, number> = { "1b": 0, xbh: 0, hr: 0, out: 0 };
    for (const p of points) c[p.kind] += 1;
    return c;
  }, [points]);
  // Outs first so hits sit on top.
  const drawOrder = useMemo(
    () => points.map((p, i) => ({ p, i })).sort((a, b) => KIND_ORDER.indexOf(b.p.kind) - KIND_ORDER.indexOf(a.p.kind)),
    [points]
  );

  const lf = fieldPoint(-45, 330);
  const rf = fieldPoint(45, 330);
  const cf = fieldPoint(0, 400);
  const lcf = fieldPoint(-22.5, 375);
  const rcf = fieldPoint(22.5, 375);
  const fence = `M ${lf.x} ${lf.y} Q ${2 * lcf.x - (lf.x + cf.x) / 2} ${2 * lcf.y - (lf.y + cf.y) / 2} ${cf.x} ${cf.y} Q ${
    2 * rcf.x - (cf.x + rf.x) / 2
  } ${2 * rcf.y - (cf.y + rf.y) / 2} ${rf.x} ${rf.y}`;
  const first = fieldPoint(45, 90);
  const second = fieldPoint(0, 127.3);
  const third = fieldPoint(-45, 90);
  const dirtL = fieldPoint(-45, 150);
  const dirtR = fieldPoint(45, 150);
  const dirtTop = fieldPoint(0, 155);
  const dirtArc = `M ${HOME.x} ${HOME.y} L ${dirtL.x} ${dirtL.y} Q ${dirtTop.x} ${dirtTop.y - 26} ${dirtR.x} ${dirtR.y} Z`;
  const r = compact ? 2.6 : 2.2;
  const hovered = hover != null ? points[hover] : null;
  const missing = data.length - points.length;

  return (
    <div className={`spray-loc ${className}`}>
      <div className="relative">
        <svg
          viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
          className={`w-full ${compact ? "max-w-[360px]" : "max-w-[480px]"} mx-auto block`}
          role="img"
          aria-label={`Spray chart: ${points.length} balls in play. ${KIND_ORDER.map((k) => `${KIND_LABEL[k]} ${counts[k]}`).join(", ")}.`}
          onMouseLeave={() => setHover(null)}
        >
          <path d={`M ${HOME.x} ${HOME.y} L ${lf.x} ${lf.y} ${fence.slice(fence.indexOf("Q") - 1)} Z`} fill="var(--spray-grass)" />
          <path d={dirtArc} fill="var(--spray-dirt)" />
          <path d={fence} fill="none" stroke="var(--spray-line)" strokeWidth={0.8} />
          <line x1={HOME.x} y1={HOME.y} x2={lf.x} y2={lf.y} stroke="var(--spray-line)" strokeWidth={0.6} />
          <line x1={HOME.x} y1={HOME.y} x2={rf.x} y2={rf.y} stroke="var(--spray-line)" strokeWidth={0.6} />
          <polygon
            points={`${HOME.x},${HOME.y} ${first.x},${first.y} ${second.x},${second.y} ${third.x},${third.y}`}
            fill="none"
            stroke="var(--spray-line)"
            strokeWidth={0.5}
          />
          {drawOrder.map(({ p, i }) => (
            <g key={i} opacity={hover != null && hover !== i ? 0.45 : 1}>
              <Marker kind={p.kind} x={p.px} y={p.py} r={hover === i ? r * 1.4 : r} />
            </g>
          ))}
          {/* Hit targets larger than the marks. */}
          {drawOrder.map(({ p, i }) => (
            <circle
              key={`t${i}`}
              cx={p.px}
              cy={p.py}
              r={5}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={0}
              aria-label={`${RESULT_LABEL[p.result] ?? p.result}${p.batted_ball_type ? `, ${BB_LABEL[p.batted_ball_type] ?? p.batted_ball_type}` : ""}, about ${p.ft} feet`}
            />
          ))}
        </svg>
        {hovered ? (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text)] shadow-lg"
            style={{
              left: `${((hovered.px - VIEW.x) / VIEW.w) * 100}%`,
              top: `calc(${((hovered.py - VIEW.y) / VIEW.h) * 100}% - 8px)`,
            }}
          >
            <span className="font-semibold">{RESULT_LABEL[hovered.result] ?? hovered.result}</span>
            {hovered.batted_ball_type ? (
              <span className="text-[var(--text-muted)]"> · {BB_LABEL[hovered.batted_ball_type] ?? hovered.batted_ball_type}</span>
            ) : null}
            <span className="block text-[var(--text-muted)]">~{hovered.ft} ft from home plate</span>
          </div>
        ) : null}
      </div>
      <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-[var(--text)]" aria-label="Legend">
        {KIND_ORDER.map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <LegendSwatch kind={k} />
            {KIND_LABEL[k]}
            <span className="tabular-nums text-[var(--text-muted)]">{counts[k]}</span>
          </li>
        ))}
      </ul>
      {points.length === 0 ? (
        <p className="mt-2 text-center text-xs text-[var(--text-muted)]">No batted-ball locations in this sample.</p>
      ) : missing > 0 ? (
        <p className="mt-1 text-center text-xs text-[var(--text-muted)]">
          {missing} of {data.length} balls in play {missing === 1 ? "has" : "have"} no recorded location (games recorded
          live in the app).
        </p>
      ) : null}
    </div>
  );
}
