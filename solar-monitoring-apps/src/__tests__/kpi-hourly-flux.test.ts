import { describe, expect, it } from "vitest";

import { buildHourlyMeanFlux } from "../../lib/influx/queries";

describe("buildHourlyMeanFlux", () => {
  it("scopes firmware measurement, device_id tag, field, and mean window", () => {
    const flux = buildHourlyMeanFlux({ bucket: "b", deviceId: "pv-monitoring-01", field: "mppt_charging_power", range: "24h" });

    expect(flux).toContain('r._measurement == "pv_monitoring"');
    expect(flux).toContain('r["device_id"] == "pv-monitoring-01"');
    expect(flux).toContain('r._field == "mppt_charging_power"');
    expect(flux).toMatch(/group\(columns: \["_field"\]\)\s+\|> aggregateWindow\(every: 1h, fn: mean, createEmpty: true\)/);
  });

  it("uses shorter buckets for 1h and longer for 7d", () => {
    const flux = (range: "1h" | "7d") => buildHourlyMeanFlux({ bucket: "b", deviceId: "x", field: "mppt_pv_voltage", range });
    expect(flux("1h")).toContain("aggregateWindow(every: 2m,");
    expect(flux("7d")).toContain("aggregateWindow(every: 6h,");
  });
});
