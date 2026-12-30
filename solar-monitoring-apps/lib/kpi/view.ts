import { FAULT_NAMES, INVERTER_LIMITS } from "@/lib/influx/influx-schema";
import type { DailyEnergy, DeviceSnapshot, HistoryPoint, LatestKpiResponse } from "@/lib/kpi/types";

export const DEVICE_ID_PATTERN = /^[A-Za-z0-9:_-]{1,128}$/;

/** The firmware writes every 5 s; a device is considered silent after this long. */
const STALE_AFTER_S = 60;

/** Below this the panel is idle: the controller resolves 0.1 W and idles around zero at night. */
const PRODUCING_FROM_W = 1;

const WIB_OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;

type PowerKey = "pvPower" | "acPower";

/** Energy from mean power per window; `null` when nothing was measured. */
export function energyKwh(points: HistoryPoint[], key: PowerKey): number | null {
  const measured = points.filter((p) => p[key] != null);
  if (!measured.length) return null;
  return measured.reduce((sum, p) => sum + p[key]! * p.hours, 0) / 1000;
}

export function peak(points: HistoryPoint[], key: PowerKey): number | null {
  const values = points.flatMap((p) => p[key] ?? []);
  return values.length ? Math.max(...values) : null;
}

function wibDate(ms: number) {
  return new Date(ms + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** The last seven WIB calendar days, today included. */
export function dailyEnergy(points: HistoryPoint[], asOf: Date): DailyEnergy[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = wibDate(asOf.getTime() - (6 - i) * DAY_MS);
    const day = points.filter((p) => wibDate(p.t) === date);
    return { date, pvKwh: energyKwh(day, "pvPower"), acKwh: energyKwh(day, "acPower") };
  });
}

export type Freshness = { state: "live" | "stale" | "none"; label: string };

/** Age of the newest point, measured on the server clock (`asOf`). */
export function describeFreshness(asOf: string | undefined, time: string | null | undefined): Freshness {
  const age = Math.round((Date.parse(asOf ?? "") - Date.parse(time ?? "")) / 1000);
  if (!Number.isFinite(age)) return { state: "none", label: "No data" };

  const seconds = Math.max(0, age);
  if (seconds <= STALE_AFTER_S) return { state: "live", label: `Updated ${seconds} s ago` };

  const ago =
    seconds < 3600
      ? `${Math.round(seconds / 60)} min`
      : seconds < 86_400
        ? `${Math.round(seconds / 3600)} h`
        : `${Math.round(seconds / 86_400)} d`;
  return { state: "stale", label: `Last data ${ago} ago` };
}

export function activeFaults(code: number | null | undefined): string[] {
  if (!code) return [];
  const names: string[] = [];
  for (let bit = 0; bit < 16; bit++) {
    if (code & (1 << bit)) names.push(FAULT_NAMES[bit] ?? `Unknown fault (bit ${bit})`);
  }
  return names;
}

/** Same checks as `InverterData::hasAlert`. */
export function inverterAlerts(s: DeviceSnapshot): string[] {
  const { inverter_ac_voltage: volts, inverter_ac_current: amps, inverter_ac_power: watts } = s;
  const alerts: string[] = [];
  if (volts != null && volts > INVERTER_LIMITS.maxVoltage) alerts.push(`AC voltage above ${INVERTER_LIMITS.maxVoltage} V`);
  if (volts != null && volts < INVERTER_LIMITS.minVoltage) alerts.push(`AC voltage below ${INVERTER_LIMITS.minVoltage} V`);
  if (amps != null && amps > INVERTER_LIMITS.maxCurrent) alerts.push(`AC current above ${INVERTER_LIMITS.maxCurrent} A`);
  if (watts != null && watts > INVERTER_LIMITS.maxPower) alerts.push(`AC power above ${INVERTER_LIMITS.maxPower} W`);
  return alerts;
}

export type PanelState = "producing" | "idle" | "fault" | "offline";

export const PANEL_STATE_LABEL: Record<PanelState, string> = {
  producing: "Producing",
  idle: "Idle",
  fault: "Fault",
  offline: "Offline",
};

export function panelState(latest: LatestKpiResponse | null): PanelState {
  if (!latest || describeFreshness(latest.asOf, latest.time).state !== "live") return "offline";
  if (latest.snapshot.mppt_fault_code) return "fault";
  return (latest.snapshot.mppt_charging_power ?? 0) >= PRODUCING_FROM_W ? "producing" : "idle";
}

export type PowerBalance = { solar: number; ac: number; dc: number; battery: number };

/**
 * Solar power and both loads share the battery bus, so the battery takes or supplies the
 * difference. Positive = charging. Inverter losses are not measured and end up in this figure.
 */
export function powerBalance(s: DeviceSnapshot): PowerBalance | null {
  const { mppt_charging_power: solar, inverter_ac_power: ac, mppt_load_power: dc } = s;
  if (solar == null || ac == null) return null;
  return { solar, ac, dc: dc ?? 0, battery: solar - ac - (dc ?? 0) };
}
