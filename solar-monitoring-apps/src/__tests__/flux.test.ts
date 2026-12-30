import { describe, expect, it } from "vitest";

import { buildHistoryFlux, buildLatestFlux } from "../../lib/influx/queries";

describe("buildLatestFlux", () => {
  it("scopes measurement and device, and escapes literals", () => {
    const flux = buildLatestFlux({ bucket: 'b"x', deviceId: "Kirei-PV" });
    expect(flux).toContain('from(bucket: "b\\"x")');
    expect(flux).toContain('r._measurement == "pv_monitoring" and r["device_id"] == "Kirei-PV"');
    expect(flux).toContain("charging_status");
  });
});

describe("buildHistoryFlux", () => {
  it("drops impossible samples per field before averaging", () => {
    const flux = buildHistoryFlux({ bucket: "b", deviceId: "d", range: "24h", every: "15m" });
    expect(flux).toMatch(
      /_field == "inverter_ac_power"\)\s+\|> filter\(fn: \(r\) => r\._value >= 0\.0 and r\._value <= 23000\.0\)[\s\S]*?every: 15m, fn: mean, createEmpty: true/,
    );
    expect(flux).toMatch(/_field == "inverter_valid"\)\s+\|> toFloat\(\)/);
  });
});
