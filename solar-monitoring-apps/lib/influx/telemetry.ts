import "server-only";

import { getQueryApi } from "@/lib/influx/client";
import { normalizeHistory, normalizeLatest } from "@/lib/influx/normalize";
import { buildHistoryFlux, buildLatestFlux, WINDOW_FOR_RANGE, type KpiRangePreset } from "@/lib/influx/queries";
import type { DailyResponse, HistoryResponse, LatestKpiResponse } from "@/lib/kpi/types";
import { dailyEnergy } from "@/lib/kpi/view";

async function collect(flux: string) {
  const queryApi = await getQueryApi();
  return queryApi.collectRows<Record<string, unknown>>(flux);
}

async function bucketName() {
  const { env } = await import("@/lib/env");
  return env.INFLUX_BUCKET;
}

export async function readLatest(deviceId: string): Promise<LatestKpiResponse> {
  const rows = await collect(buildLatestFlux({ bucket: await bucketName(), deviceId }));
  return normalizeLatest({ deviceId, rows, asOf: new Date() });
}

export async function readHistory(deviceId: string, range: KpiRangePreset): Promise<HistoryResponse> {
  const flux = buildHistoryFlux({ bucket: await bucketName(), deviceId, range, every: WINDOW_FOR_RANGE[range] });
  const rows = await collect(flux);
  const asOf = new Date();
  return { deviceId, range, asOf: asOf.toISOString(), points: normalizeHistory(rows, asOf) };
}

/** Short windows so that hours in which the device was off are not counted as production. */
export async function readDaily(deviceId: string): Promise<DailyResponse> {
  const flux = buildHistoryFlux({ bucket: await bucketName(), deviceId, range: "7d", every: "10m" });
  const rows = await collect(flux);
  const asOf = new Date();
  return { deviceId, days: dailyEnergy(normalizeHistory(rows, asOf), asOf) };
}
