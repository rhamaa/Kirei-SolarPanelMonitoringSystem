import {
  CHARGING_STATUS_TAG,
  INVERTER_BOUNDS,
  MPPT_BOUNDS,
  type InverterField,
  type MpptField,
} from "@/lib/influx/influx-schema";
import type { DeviceSnapshot, HistoryPoint, LatestKpiResponse } from "@/lib/kpi/types";

type FluxRow = Record<string, unknown>;

function toFiniteNumber(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function rowTime(row: FluxRow): number | null {
  const raw = row["_time"];
  const ms = raw instanceof Date ? raw.getTime() : typeof raw === "string" ? Date.parse(raw) : NaN;
  return Number.isFinite(ms) ? ms : null;
}

function within(value: number | null, [min, max]: readonly [number, number]) {
  return value != null && value >= min && value <= max;
}

/** One row per field (`buildLatestFlux`) to one snapshot. */
export function normalizeLatest(args: { deviceId: string; rows: FluxRow[]; asOf: Date }): LatestKpiResponse {
  const raw = new Map<string, unknown>();
  let newest: number | null = null;
  let chargingStatus: number | null = null;

  for (const row of args.rows) {
    const field = row["_field"];
    const t = rowTime(row);
    if (typeof field !== "string" || t == null) continue;
    raw.set(field, row["_value"]);
    if (newest == null || t > newest) {
      newest = t;
      chargingStatus = toFiniteNumber(row[CHARGING_STATUS_TAG]);
    }
  }

  const mppt = Object.fromEntries(
    Object.entries(MPPT_BOUNDS).map(([field, bounds]) => {
      const value = toFiniteNumber(raw.get(field));
      return [field, within(value, bounds) ? value : null];
    }),
  ) as Record<MpptField, number | null>;

  // Without meter data the firmware writes zeros and `inverter_valid = false`. A corrupt frame garbles
  // several fields at once, so one impossible value discredits the whole meter reading.
  const valid = raw.has("inverter_valid") ? String(raw.get("inverter_valid")) === "true" : null;
  const inverterValues = Object.entries(INVERTER_BOUNDS).map(
    ([field, bounds]) => [field, toFiniteNumber(raw.get(field)), bounds] as const,
  );
  const trusted = valid !== false && inverterValues.every(([, value, bounds]) => value == null || within(value, bounds));
  const inverter = Object.fromEntries(
    inverterValues.map(([field, value]) => [field, trusted ? value : null]),
  ) as Record<InverterField, number | null>;

  const snapshot: DeviceSnapshot = {
    ...mppt,
    ...inverter,
    charging_status: chargingStatus,
    mppt_fault_code: toFiniteNumber(raw.get("mppt_fault_code")),
    inverter_valid: valid,
    wifi_rssi: toFiniteNumber(raw.get("wifi_rssi")),
  };

  return {
    deviceId: args.deviceId,
    asOf: args.asOf.toISOString(),
    time: newest == null ? null : new Date(newest).toISOString(),
    snapshot,
  };
}

/** Rows of `buildHistoryFlux` to one point per window, oldest first. */
export function normalizeHistory(rows: FluxRow[], asOf: Date): HistoryPoint[] {
  const windows = new Map<number, Record<string, number | null>>();
  for (const row of rows) {
    const t = rowTime(row);
    const field = row["_field"];
    if (t == null || typeof field !== "string") continue;
    const window = windows.get(t) ?? {};
    window[field] = toFiniteNumber(row["_value"]);
    windows.set(t, window);
  }

  const times = [...windows.keys()].sort((a, b) => a - b);
  return times.map((t, i) => {
    const w = windows.get(t)!;
    const end = times[i + 1] ?? Math.max(t, asOf.getTime());
    // Samples without meter data count as 0 W in the mean; scale them back out.
    const validShare = w.inverter_valid ?? null;
    const ac = w.inverter_ac_power ?? null;
    return {
      t,
      hours: (end - t) / 3_600_000,
      pvPower: w.mppt_charging_power ?? null,
      acPower: ac == null || validShare === 0 ? null : ac / (validShare ?? 1),
      pvVoltage: w.mppt_pv_voltage ?? null,
      batteryVoltage: w.mppt_battery_voltage ?? null,
    };
  });
}
