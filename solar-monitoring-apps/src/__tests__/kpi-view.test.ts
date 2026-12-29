import { describe, expect, it } from "vitest";

import { describeFreshness, energyKwh, mergeSeries } from "../../lib/kpi/view";

const series = (values: Array<number | null>) => ({
  deviceId: "d",
  field: "mppt_charging_power",
  asOf: "2026-01-15T12:00:00.000Z",
  range: "24h" as const,
  aggregateEvery: "1h",
  bucketDurationHours: 1,
  points: values.map((value, i) => ({ time: `2026-01-15T0${i}:00:00.000Z`, value })),
});

describe("mergeSeries", () => {
  it("keeps empty buckets as gaps and aligns series by time", () => {
    const rows = mergeSeries({ pv: series([10, null, 0]), ac: series([3]) });

    expect(rows.map((r) => [r.pv, r.ac])).toEqual([[10, 3], [null, null], [0, null]]);
  });

  it("returns no rows when nothing was measured", () => {
    expect(mergeSeries({ pv: series([null, null]), ac: undefined })).toEqual([]);
  });
});

describe("energyKwh", () => {
  it("sums mean watts times bucket hours, unknown without data", () => {
    expect(energyKwh(series([500, null, 1500]))).toBe(2);
    expect(energyKwh(series([null]))).toBeNull();
    expect(energyKwh(undefined)).toBeNull();
  });
});

describe("describeFreshness", () => {
  const asOf = "2026-01-15T12:00:00.000Z";

  it("is live within a minute, stale after, and says when there is nothing", () => {
    expect(describeFreshness(asOf, "2026-01-15T11:59:52.000Z")).toEqual({ state: "live", label: "Updated 8 s ago" });
    expect(describeFreshness(asOf, "2026-01-15T11:45:00.000Z")).toEqual({ state: "stale", label: "Last data 15 min ago" });
    expect(describeFreshness(asOf, null)).toEqual({ state: "none", label: "No data" });
  });
});
