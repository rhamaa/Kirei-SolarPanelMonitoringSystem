import { describe, expect, it } from "vitest";

import type { DeviceSnapshot, HistoryPoint } from "../../lib/kpi/types";
import {
  activeFaults,
  dailyEnergy,
  describeFreshness,
  energyKwh,
  inverterAlerts,
  panelState,
  powerBalance,
} from "../../lib/kpi/view";

const point = (iso: string, pvPower: number | null, hours = 1): HistoryPoint => ({
  t: Date.parse(iso),
  hours,
  pvPower,
  acPower: null,
  pvVoltage: null,
  batteryVoltage: null,
});

const snapshot = (values: Partial<DeviceSnapshot>) => values as DeviceSnapshot;

describe("energyKwh", () => {
  it("weights mean watts by window length, unknown without data", () => {
    expect(energyKwh([point("2026-01-15T01:00:00Z", 500), point("2026-01-15T02:00:00Z", 1500, 0.5)], "pvPower")).toBe(1.25);
    expect(energyKwh([point("2026-01-15T01:00:00Z", null)], "pvPower")).toBeNull();
  });
});

describe("dailyEnergy", () => {
  it("splits days at midnight WIB", () => {
    const days = dailyEnergy(
      [point("2026-01-14T16:00:00Z", 1000), point("2026-01-14T17:00:00Z", 2000)],
      new Date("2026-01-15T05:00:00Z"),
    );
    expect(days).toHaveLength(7);
    expect(days.slice(-2).map((d) => [d.date, d.pvKwh])).toEqual([
      ["2026-01-14", 1],
      ["2026-01-15", 2],
    ]);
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

describe("panelState", () => {
  const at = (time: string, values: Partial<DeviceSnapshot>) =>
    panelState({ deviceId: "d", asOf: "2026-01-15T12:00:00Z", time, snapshot: snapshot(values) });

  it("ranks silence above faults above output", () => {
    expect(at("2026-01-15T11:59:55Z", { mppt_charging_power: 52, mppt_fault_code: 0 })).toBe("producing");
    expect(at("2026-01-15T11:59:55Z", { mppt_charging_power: 0, mppt_fault_code: 0 })).toBe("idle");
    expect(at("2026-01-15T11:59:55Z", { mppt_charging_power: 52, mppt_fault_code: 1 })).toBe("fault");
    expect(at("2026-01-15T11:00:00Z", { mppt_charging_power: 52, mppt_fault_code: 1 })).toBe("offline");
    expect(panelState(null)).toBe("offline");
  });
});

describe("firmware rules", () => {
  it("names fault bits like the firmware", () => {
    expect(activeFaults(0)).toEqual([]);
    expect(activeFaults(0b10000000001)).toEqual(["Battery over voltage", "PV over voltage"]);
    expect(activeFaults(1 << 14)).toEqual(["Unknown fault (bit 14)"]);
  });

  it("uses the firmware's inverter limits", () => {
    expect(inverterAlerts(snapshot({ inverter_ac_voltage: 231, inverter_ac_current: 1, inverter_ac_power: 200 }))).toEqual([]);
    expect(inverterAlerts(snapshot({ inverter_ac_voltage: 175, inverter_ac_current: 11, inverter_ac_power: 2100 }))).toHaveLength(3);
    expect(inverterAlerts(snapshot({ inverter_ac_voltage: null }))).toEqual([]);
  });

  it("lets the battery cover the difference", () => {
    expect(powerBalance(snapshot({ mppt_charging_power: 50, inverter_ac_power: 80, mppt_load_power: 0 }))?.battery).toBe(-30);
    expect(powerBalance(snapshot({ mppt_charging_power: 50, inverter_ac_power: null }))).toBeNull();
  });
});
