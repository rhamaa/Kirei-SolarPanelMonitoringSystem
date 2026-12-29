"use client";

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { KpiRangePreset } from "@/lib/influx/queries";
import { formatInfluxIsoTooltipWib, formatInfluxTick } from "@/lib/kpi/chart-timezone";
import type { HourlySeriesResponse } from "@/lib/kpi/types";
import { mergeSeries, type ChartRow } from "@/lib/kpi/view";

const TICK = { fontSize: 11, fill: "var(--muted)" };

/** Lines skip gaps, so a measured bucket with no measured neighbour needs its own dot. */
function isolatedDot(rows: Array<ChartRow<string>>, field: string, color: string) {
  return function Dot({ cx, cy, index = 0 }: { cx?: number; cy?: number; index?: number }) {
    const alone = rows[index]?.[field] != null && rows[index - 1]?.[field] == null && rows[index + 1]?.[field] == null;
    return alone ? <circle key={index} cx={cx} cy={cy} r={4} fill={color} /> : <g key={index} />;
  };
}

export function TrendChart(props: {
  title: string;
  unit: string;
  range: KpiRangePreset;
  fromZero?: boolean;
  lines: Array<{ field: string; name: string; color: string; series: HourlySeriesResponse | undefined }>;
}) {
  const { title, unit, range, fromZero, lines } = props;
  const rows = mergeSeries(Object.fromEntries(lines.map((l) => [l.field, l.series])));

  return (
    <section className="flex h-56 min-w-0 flex-col rounded-lg border border-line bg-surface p-3 lg:h-full lg:min-h-0">
      <h2 className="flex justify-between gap-3 text-sm font-semibold">
        {title}
        <span className="font-normal text-muted">{unit}</span>
      </h2>
      <div className="min-h-0 flex-1 pt-2">
        {!rows.length ? (
          <p className="grid h-full place-items-center text-sm text-muted">No data in this range</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                domain={["dataMin", "dataMax"]}
                tickFormatter={(v) => formatInfluxTick(v, range)}
                tick={TICK}
                stroke="var(--line)"
                minTickGap={32}
              />
              <YAxis
                tick={TICK}
                axisLine={false}
                tickLine={false}
                width={36}
                domain={fromZero ? [0, "auto"] : ["auto", "auto"]}
              />
              <Tooltip
                contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 6, fontSize: 12 }}
                itemStyle={{ color: "var(--text)" }}
                labelFormatter={(t) => formatInfluxIsoTooltipWib(new Date(Number(t)).toISOString())}
                formatter={(v) => `${Number(v).toFixed(2)} ${unit}`}
              />
              {lines.length > 1 ? (
                <Legend
                  verticalAlign="top"
                  align="right"
                  wrapperStyle={{ fontSize: 12 }}
                  formatter={(name) => <span style={{ color: "var(--text)" }}>{name}</span>}
                />
              ) : null}
              {lines.map((l) => (
                <Line
                  key={l.field}
                  dataKey={l.field}
                  name={l.name}
                  stroke={l.color}
                  strokeWidth={2}
                  dot={isolatedDot(rows, l.field, l.color)}
                  activeDot={{ r: 4 }}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
