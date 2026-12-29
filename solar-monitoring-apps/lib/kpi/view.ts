import type { HourlySeriesResponse } from "@/lib/kpi/types";

/** A device that writes every few seconds is considered silent after this long. */
const STALE_AFTER_S = 60;

export type ChartRow<K extends string> = { t: number } & Record<K, number | null>;

/** One row per bucket time across several series; unmeasured buckets stay `null`. */
export function mergeSeries<K extends string>(
  series: Record<K, HourlySeriesResponse | undefined>,
): Array<ChartRow<K>> {
  const keys = Object.keys(series) as K[];
  const byTime = new Map<number, Record<string, number | null>>();
  let measured = false;

  for (const key of keys) {
    for (const point of series[key]?.points ?? []) {
      const t = Date.parse(point.time);
      if (!Number.isFinite(t)) continue;
      let row = byTime.get(t);
      if (!row) {
        row = Object.fromEntries(keys.map((k) => [k, null]));
        byTime.set(t, row);
      }
      row[key] = point.value;
      if (point.value != null) measured = true;
    }
  }

  if (!measured) return [];
  return [...byTime].sort(([a], [b]) => a - b).map(([t, values]) => ({ t, ...values }) as ChartRow<K>);
}

/** Energy from mean power per bucket. */
export function energyKwh(series: HourlySeriesResponse | undefined): number | null {
  const values = (series?.points ?? []).flatMap((p) => (p.value == null ? [] : [p.value]));
  if (!series || !values.length) return null;
  return values.reduce((sum, watts) => sum + watts * series.bucketDurationHours, 0) / 1000;
}

export type Freshness = { state: "live" | "stale" | "none"; label: string };

/** Age of the newest point, measured on the server clock (`asOf`). */
export function describeFreshness(asOf: string | undefined, time: string | null | undefined): Freshness {
  const age = Math.round((Date.parse(asOf ?? "") - Date.parse(time ?? "")) / 1000);
  if (!Number.isFinite(age)) return { state: "none", label: "No data" };

  const seconds = Math.max(0, age);
  if (seconds <= STALE_AFTER_S) return { state: "live", label: `Updated ${seconds} s ago` };

  const ago =
    seconds < 3600 ? `${Math.round(seconds / 60)} min` : seconds < 86_400 ? `${Math.round(seconds / 3600)} h` : `${Math.round(seconds / 86_400)} d`;
  return { state: "stale", label: `Last data ${ago} ago` };
}
