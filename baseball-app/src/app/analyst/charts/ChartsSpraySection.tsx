"use client";

import { useState } from "react";
import type { SprayPoint, SprayResultFilterKey } from "@/lib/sprayChartFilters";
import {
  SprayChartForView,
  SprayChartViewToggle,
  sprayRowsHaveLocations,
  type SprayChartView,
} from "@/components/analyst/PlayerSprayChartsSection";
import { CHARTS_SAMPLE_WARNING_BIP } from "./chartTypes";
import { sprayResultLabel } from "./chartsFilters";

type SpraySplit = {
  pas: readonly unknown[];
  data: SprayPoint[];
  hits: number;
  outs: number;
};

type ChartsSpraySectionProps = {
  spray: SprayResultFilterKey;
  rhb: SpraySplit;
  lhb: SpraySplit;
  pitchingLhb: SpraySplit;
  pitchingRhb: SpraySplit;
};

function SprayCard({
  title,
  description,
  split,
  hand,
  view,
}: {
  title: string;
  description: string;
  split: SpraySplit;
  hand: "L" | "R";
  view: SprayChartView;
}) {
  const { pas, data, hits, outs } = split;
  return (
    <section className="card-tech rounded-lg border border-[var(--border)] p-5">
      <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[var(--text)]">{title}</h3>
      <p className="charts-spray-card-desc mt-1 text-xs text-[var(--text-muted)]">{description}</p>
      <p className="mt-1 text-xs tabular-nums">
        <span className="text-[var(--accent)]">{pas.length}</span>
        <span className="text-[var(--text-muted)]"> BIP · </span>
        <span className="text-[var(--accent)]">{hits}</span>
        <span className="text-[var(--text-muted)]"> hits · </span>
        <span className="text-[var(--accent)]">{outs}</span>
        <span className="text-[var(--text-muted)]"> outs</span>
      </p>
      {pas.length < CHARTS_SAMPLE_WARNING_BIP && pas.length > 0 && (
        <p className="mt-2 text-xs text-amber-300">Small sample ({pas.length} BIP).</p>
      )}
      {pas.length === 0 && <p className="mt-2 text-xs text-[var(--text-muted)]">No BIP in this filter.</p>}
      <div className="mt-4 min-h-[280px]">
        <SprayChartForView view={view} rows={data} hand={hand} />
      </div>
    </section>
  );
}

export function ChartsSpraySection({
  spray,
  rhb,
  lhb,
  pitchingLhb,
  pitchingRhb,
}: ChartsSpraySectionProps) {
  const [chosenView, setView] = useState<SprayChartView>("spots");
  const hasLocations = [rhb, lhb, pitchingLhb, pitchingRhb].some((s) => sprayRowsHaveLocations(s.data));
  const view: SprayChartView = hasLocations ? chosenView : "zones";
  return (
    <>
      {hasLocations ? (
        <div className="flex items-center justify-end gap-2 text-xs text-[var(--text-muted)]" data-pdf-exclude>
          <span>Spray view</span>
          <SprayChartViewToggle view={view} onChange={setView} />
        </div>
      ) : null}
      <div id="charts-spray-batter" data-pdf-avoid-break className="charts-pdf-block scroll-mt-28 space-y-3">
        <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text)]">
          Team batter — balls in play ({sprayResultLabel(spray)})
        </h2>
        <div className="grid gap-6 lg:grid-cols-2">
          <SprayCard
            title="Right-handed batters"
            description="Balls in play from RHB and switch hitters when batting right (vs LHP). LF on the left."
            split={rhb}
            hand="R"
            view={view}
          />
          <SprayCard
            title="Left-handed batters"
            description="Balls in play from LHB and switch hitters when batting left (vs RHP). LF on the left."
            split={lhb}
            hand="L"
            view={view}
          />
        </div>
      </div>

      <div id="charts-spray-pitching" data-pdf-avoid-break className="charts-pdf-block scroll-mt-28 space-y-3">
        <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text)]">
          Team pitching — balls in play allowed ({sprayResultLabel(spray)})
        </h2>
        <p className="charts-spray-card-desc text-xs text-[var(--text-muted)]">
          Splits by opposing batter (your pitcher on the mound). Spray result filter applies here too.
        </p>
        <div className="grid gap-6 lg:grid-cols-2">
          <SprayCard
            title="vs LHB"
            description="Left-handed batters and switch hitters batting left (vs RHP)."
            split={pitchingLhb}
            hand="L"
            view={view}
          />
          <SprayCard
            title="vs RHB"
            description="Right-handed batters and switch hitters batting right (vs LHP)."
            split={pitchingRhb}
            hand="R"
            view={view}
          />
        </div>
      </div>
    </>
  );
}
