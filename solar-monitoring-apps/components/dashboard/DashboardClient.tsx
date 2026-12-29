"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { INFLUX_CHART_FIELDS, type InfluxChartField } from "@/lib/influx/hourly-fields";
import type { KpiRangePreset } from "@/lib/influx/queries";
import type { HourlySeriesResponse, LatestKpiResponse } from "@/lib/kpi/types";

import { DashboardView } from "./DashboardView";

const DEVICE_ID_RE = /^[A-Za-z0-9:_-]{1,128}$/;
const POLL_MS = 8000;

export type Series = Partial<Record<InfluxChartField, HourlySeriesResponse>>;

/** One response set, tagged with the query it answers so another device's data is never shown. */
type Result = { key: string; latest: LatestKpiResponse | null; series: Series; error: string | null };

async function load(deviceId: string, range: KpiRangePreset) {
  const query = new URLSearchParams({ device_id: deviceId, range });
  const [latestRes, ...seriesRes] = await Promise.all([
    fetch(`/api/kpi/latest?${query}`, { cache: "no-store" }),
    ...INFLUX_CHART_FIELDS.map((field) => fetch(`/api/kpi/hourly?${query}&field=${field}`, { cache: "no-store" })),
  ]);
  if (!latestRes.ok) throw new Error("InfluxDB could not be read.");

  const series: Series = {};
  await Promise.all(
    seriesRes.map(async (res, i) => {
      if (res.ok) series[INFLUX_CHART_FIELDS[i]] = (await res.json()) as HourlySeriesResponse;
    }),
  );
  return { latest: (await latestRes.json()) as LatestKpiResponse, series };
}

export function DashboardClient(props: { defaultDeviceId: string; defaultRange: KpiRangePreset }) {
  const [deviceId, setDeviceId] = useState(props.defaultDeviceId);
  const [range, setRange] = useState<KpiRangePreset>(props.defaultRange);
  const [result, setResult] = useState<Result | null>(null);
  const latestRequest = useRef(0);

  const key = `${deviceId}|${range}`;

  const refresh = useCallback(() => {
    const request = ++latestRequest.current;
    const key = `${deviceId}|${range}`;
    load(deviceId, range).then(
      (data) => {
        if (request === latestRequest.current) setResult({ key, ...data, error: null });
      },
      (error: unknown) => {
        if (request !== latestRequest.current) return;
        const message = error instanceof Error ? error.message : "InfluxDB could not be read.";
        setResult({ key, latest: null, series: {}, error: message });
      },
    );
  }, [deviceId, range]);

  useEffect(() => {
    refresh();
    const id = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(id);
  }, [refresh]);

  const current = result?.key === key ? result : null;

  return (
    <DashboardView
      deviceId={deviceId}
      onDeviceChange={(id) => {
        const ok = DEVICE_ID_RE.test(id);
        if (ok) setDeviceId(id);
        return ok;
      }}
      range={range}
      onRangeChange={setRange}
      loading={!current}
      error={current?.error ?? null}
      latest={current?.latest ?? null}
      series={current?.series ?? {}}
    />
  );
}
