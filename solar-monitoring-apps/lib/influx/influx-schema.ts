/**
 * Schema written by the firmware (`PV-Monitoring-System`, SendDataTask): one measurement,
 * tag `device_id`, field names identical to `DeviceSnapshot` keys.
 */
export const INFLUX_MEASUREMENT = "pv_monitoring";
export const INFLUX_DEVICE_TAG = "device_id";

function rowTimeIso(row: Record<string, unknown>): string | null {
  const t = row["_time"];
  if (t instanceof Date) return t.toISOString();
  if (typeof t === "string") {
    const d = new Date(t);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return null;
}

/** Pivot "last row per `_field`" results into one wide row for `normalizeLatestKpi`. */
export function mergeLatestFieldRowsToCanonicalRow(
  rows: Array<Record<string, unknown>>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  let latestTime: string | null = null;

  for (const r of rows) {
    const field = r["_field"];
    if (typeof field !== "string") continue;
    out[field] = r["_value"];
    const iso = rowTimeIso(r);
    if (iso && (!latestTime || iso > latestTime)) latestTime = iso;
  }

  if (latestTime) out["_time"] = latestTime;
  return out;
}
