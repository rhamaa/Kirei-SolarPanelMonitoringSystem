"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { KpiRangePreset } from "@/lib/influx/queries";
import { formatDay, formatTick, formatTooltipTime } from "@/lib/kpi/chart-timezone";
import type { DailyEnergy, HistoryPoint } from "@/lib/kpi/types";

const TICK = { fontSize: 12, fill: "var(--muted)" };
const TOOLTIP = {
  contentStyle: {
    background: "var(--surface)",
    border: "1px solid var(--line)",
    borderRadius: 10,
    fontSize: 13,
    boxShadow: "0 8px 24px rgb(10 20 40 / 0.12)",
  },
  itemStyle: { color: "var(--text)" },
  labelStyle: { color: "var(--muted)" },
};

type SeriesKey = "pvPower" | "acPower" | "pvVoltage" | "batteryVoltage";

/** Lines skip gaps, so a measured window with no measured neighbour needs its own dot. */
function lonePointDot(points: HistoryPoint[], key: SeriesKey, color: string) {
  return function Dot({ cx, cy, index = 0 }: { cx?: number; cy?: number; index?: number }) {
    const alone = points[index]?.[key] != null && points[index - 1]?.[key] == null && points[index + 1]?.[key] == null;
    return alone ? <circle key={index} cx={cx} cy={cy} r={4} fill={color} /> : <g key={index} />;
  };
}

function Empty({ children }: { children: string }) {
  return <p className="grid h-full place-items-center text-sm text-muted">{children}</p>;
}

function timeAxis(range: KpiRangePreset) {
  return {
    dataKey: "t",
    type: "number" as const,
    domain: ["dataMin", "dataMax"] as [string, string],
    tickFormatter: (t: number) => formatTick(t, range),
    tick: TICK,
    tickLine: false,
    axisLine: { stroke: "var(--line)" },
    minTickGap: 40,
  };
}

export function PowerChart({ points, range }: { points: HistoryPoint[]; range: KpiRangePreset }) {
  if (!points.some((p) => p.pvPower != null || p.acPower != null)) return <Empty>No power readings in this range</Empty>;

  const series = [
    { key: "pvPower", name: "Solar", color: "var(--solar)" },
    { key: "acPower", name: "AC output", color: "var(--ac)" },
  ] as const;

  return (
    <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 220 }}>
      <AreaChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.2} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke="var(--line)" strokeDasharray="4 5" vertical={false} />
        <XAxis {...timeAxis(range)} />
        <YAxis tick={TICK} axisLine={false} tickLine={false} width={44} domain={[0, "auto"]} unit=" W" />
        <Tooltip
          {...TOOLTIP}
          labelFormatter={(t) => formatTooltipTime(Number(t))}
          formatter={(v) => `${Number(v).toFixed(1)} W`}
        />
        {series.map((s) => (
          <Area
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.name}
            stroke={s.color}
            strokeWidth={2}
            fill={`url(#fill-${s.key})`}
            dot={lonePointDot(points, s.key, s.color)}
            activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function VoltageChart(props: {
  points: HistoryPoint[];
  range: KpiRangePreset;
  field: "pvVoltage" | "batteryVoltage";
  name: string;
  color: string;
}) {
  const { points, range, field, name, color } = props;
  if (!points.some((p) => p[field] != null)) return <Empty>No readings in this range</Empty>;

  return (
    <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 220 }}>
      <LineChart data={points} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--line)" strokeDasharray="4 5" vertical={false} />
        <XAxis {...timeAxis(range)} />
        <YAxis tick={TICK} axisLine={false} tickLine={false} width={44} domain={["auto", "auto"]} tickCount={3} unit=" V" />
        <Tooltip
          {...TOOLTIP}
          labelFormatter={(t) => formatTooltipTime(Number(t))}
          formatter={(v) => `${Number(v).toFixed(1)} V`}
        />
        <Line
          type="monotone"
          dataKey={field}
          name={name}
          stroke={color}
          strokeWidth={2}
          dot={lonePointDot(points, field, color)}
          activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function DailyChart({ days }: { days: DailyEnergy[] }) {
  if (!days.some((d) => d.pvKwh != null || d.acKwh != null)) return <Empty>No energy recorded in the last 7 days</Empty>;

  return (
    <>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 220 }}>
        <BarChart data={days} barGap={2} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="4 5" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(d: string) => formatDay(d, "weekday")}
            tick={TICK}
            tickLine={false}
            axisLine={{ stroke: "var(--line)" }}
            interval={0}
          />
          <YAxis tick={TICK} axisLine={false} tickLine={false} width={40} tickFormatter={(v: number) => String(Number(v.toPrecision(2)))} />
          <Tooltip
            {...TOOLTIP}
            cursor={{ fill: "var(--track)" }}
            labelFormatter={(d) => formatDay(String(d), "full")}
            formatter={(v) => `${Number(v).toFixed(2)} kWh`}
          />
          <Bar dataKey="pvKwh" name="Solar" fill="var(--solar)" radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />
          <Bar dataKey="acKwh" name="AC output" fill="var(--ac)" radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
      <table className="sr-only">
        <caption>Energy per day in kWh</caption>
        <thead>
          <tr>
            <th>Day</th>
            <th>Solar</th>
            <th>AC output</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <td>{formatDay(d.date, "full")}</td>
              <td>{d.pvKwh?.toFixed(2) ?? "no data"}</td>
              <td>{d.acKwh?.toFixed(2) ?? "no data"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
