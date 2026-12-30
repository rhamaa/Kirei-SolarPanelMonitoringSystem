import { describe, expect, it } from "vitest";

import { normalizeHistory, normalizeLatest } from "../../lib/influx/normalize";

const asOf = new Date("2026-12-30T08:43:35.000Z");
const time = "2026-12-30T08:43:30.667Z";

/** Every field the firmware sends, as last stored by the real device. */
const sample = {
  mppt_pv_voltage: 74.2,
  mppt_charging_power: 52.4,
  mppt_charging_current: 1.8,
  mppt_battery_voltage: 27.5,
  mppt_load_current: 0,
  mppt_load_power: 0,
  mppt_fault_code: 0,
  inverter_valid: true,
  inverter_ac_voltage: 231.8,
  inverter_ac_current: 0.05,
  inverter_ac_power: 7.7,
  inverter_ac_energy: 0.72,
  inverter_ac_frequency: 50,
  inverter_ac_power_factor: 0.66,
  inverter_ac_apparent_power: 11.67,
  wifi_rssi: -63,
};

const latest = (overrides: Partial<Record<keyof typeof sample, unknown>> = {}) =>
  normalizeLatest({
    deviceId: "Kirei-PV",
    asOf,
    rows: Object.entries({ ...sample, ...overrides }).map(([_field, _value]) => ({
      _field,
      _value,
      _time: time,
      charging_status: "2",
    })),
  });

describe("normalizeLatest", () => {
  it("carries every firmware field and the charging_status tag", () => {
    const body = latest();
    expect(body.snapshot).toEqual({ ...sample, charging_status: 2 });
    expect(body.time).toBe(time);
  });

  it("treats the zeros sent without meter data as not measured", () => {
    const { snapshot } = latest({ inverter_valid: false, inverter_ac_voltage: 0, inverter_ac_power: 0 });
    expect(snapshot.inverter_ac_voltage).toBeNull();
    expect(snapshot.inverter_ac_power).toBeNull();
    expect(snapshot.mppt_charging_power).toBe(52.4);
  });

  it("rejects the whole meter reading when one value is impossible", () => {
    const { snapshot } = latest({ inverter_ac_power: 3681286, inverter_ac_apparent_power: 5827.59 });
    expect(snapshot.inverter_ac_power).toBeNull();
    expect(snapshot.inverter_ac_apparent_power).toBeNull();
  });

  it("is all null without rows", () => {
    const body = normalizeLatest({ deviceId: "d", rows: [], asOf });
    expect(body.time).toBeNull();
    expect(Object.values(body.snapshot).every((v) => v === null)).toBe(true);
  });
});

describe("normalizeHistory", () => {
  const row = (_field: string, _time: string, _value: number | null) => ({ _field, _time, _value });

  it("joins fields per window, keeps gaps and measures window length", () => {
    const points = normalizeHistory(
      [
        row("mppt_charging_power", "2026-12-30T08:00:00Z", 100),
        row("mppt_charging_power", "2026-12-30T08:30:00Z", null),
        row("mppt_pv_voltage", "2026-12-30T08:00:00Z", 74),
      ],
      new Date("2026-12-30T08:45:00Z"),
    );
    expect(points.map((p) => [p.hours, p.pvPower, p.pvVoltage])).toEqual([
      [0.5, 100, 74],
      [0.25, null, null],
    ]);
  });

  it("scales out samples without meter data", () => {
    const at = "2026-12-30T08:00:00Z";
    const ac = (share: number, mean: number) =>
      normalizeHistory([row("inverter_ac_power", at, mean), row("inverter_valid", at, share)], asOf)[0].acPower;
    expect(ac(0.5, 40)).toBe(80);
    expect(ac(0, 0)).toBeNull();
  });
});
