import { describe, expect, it } from "vitest";

import { mergeLatestFieldRowsToCanonicalRow } from "../../lib/influx/influx-schema";

describe("mergeLatestFieldRowsToCanonicalRow", () => {
  it("maps firmware pv_monitoring fields into a DeviceSnapshot-shaped row", () => {
    const merged = mergeLatestFieldRowsToCanonicalRow([
      { _field: "mppt_pv_voltage", _value: 99.1, _time: "2026-01-15T10:00:00.000Z" },
      { _field: "inverter_valid", _value: true, _time: "2026-01-15T10:04:00.000Z" },
      { _field: "inverter_ac_power", _value: 180, _time: "2026-01-15T10:05:00.000Z" },
    ]);

    expect(merged).toEqual({
      mppt_pv_voltage: 99.1,
      inverter_valid: true,
      inverter_ac_power: 180,
      _time: "2026-01-15T10:05:00.000Z",
    });
  });
});
