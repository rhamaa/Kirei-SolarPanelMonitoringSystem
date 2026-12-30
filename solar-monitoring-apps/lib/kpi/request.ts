import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";

import { KPI_RANGES, type KpiRangePreset } from "@/lib/influx/queries";
import { DEVICE_ID_PATTERN } from "@/lib/kpi/view";

/** Connection settings are never accepted from the client. */
const FORBIDDEN_QUERY_KEYS = new Set([
  "url",
  "org",
  "bucket",
  "token",
  "influx_url",
  "influx_org",
  "influx_bucket",
  "influx_token",
]);

const QuerySchema = z.object({
  deviceId: z.string().regex(DEVICE_ID_PATTERN),
  range: z.enum(KPI_RANGES),
});

function json(status: number, body: unknown) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Shared validation and error mapping for the read-only KPI endpoints. */
export async function handleKpiRequest(
  request: Request,
  read: (query: { deviceId: string; range: KpiRangePreset }) => Promise<unknown>,
) {
  const params = new URL(request.url).searchParams;
  for (const key of params.keys()) {
    if (FORBIDDEN_QUERY_KEYS.has(key.toLowerCase())) {
      return json(400, { error: "invalid_query", message: `Forbidden query key: ${key}` });
    }
  }

  let defaults: { DEFAULT_DEVICE_ID: string; KPI_RANGE_DEFAULT: KpiRangePreset };
  try {
    ({ env: defaults } = await import("@/lib/env"));
  } catch (e) {
    return json(500, { error: "env_invalid", message: e instanceof Error ? e.message : "Invalid server environment" });
  }

  const query = QuerySchema.safeParse({
    deviceId: params.get("device_id") ?? defaults.DEFAULT_DEVICE_ID,
    range: params.get("range") ?? defaults.KPI_RANGE_DEFAULT,
  });
  if (!query.success) return json(400, { error: "invalid_query", message: "Invalid query parameters" });

  try {
    return json(200, await read(query.data));
  } catch (e) {
    console.error("InfluxDB read failed", e instanceof Error ? e.message : e);
    return json(502, { error: "influx_unavailable" });
  }
}
