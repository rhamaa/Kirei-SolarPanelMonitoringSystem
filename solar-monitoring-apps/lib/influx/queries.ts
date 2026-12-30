import {
  CHARGING_STATUS_TAG,
  INFLUX_DEVICE_TAG,
  INFLUX_MEASUREMENT,
  INVERTER_BOUNDS,
  MPPT_BOUNDS,
} from "@/lib/influx/influx-schema";

export const KPI_RANGES = ["1h", "6h", "24h", "7d"] as const;
export type KpiRangePreset = (typeof KPI_RANGES)[number];

/** Window per range: 60 to 100 points on screen. */
export const WINDOW_FOR_RANGE: Record<KpiRangePreset, string> = { "1h": "1m", "6h": "5m", "24h": "15m", "7d": "2h" };

/** Fields drawn over time. */
export const HISTORY_FIELDS = {
  mppt_charging_power: MPPT_BOUNDS.mppt_charging_power,
  inverter_ac_power: INVERTER_BOUNDS.inverter_ac_power,
  mppt_pv_voltage: MPPT_BOUNDS.mppt_pv_voltage,
  mppt_battery_voltage: MPPT_BOUNDS.mppt_battery_voltage,
} as const;

function fluxString(value: string) {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function fluxFloat(value: number) {
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

function deviceSource(bucket: string, deviceId: string, range: string) {
  return [
    `from(bucket: ${fluxString(bucket)})`,
    `  |> range(start: -${range})`,
    `  |> filter(fn: (r) => r._measurement == "${INFLUX_MEASUREMENT}" and r["${INFLUX_DEVICE_TAG}"] == ${fluxString(deviceId)})`,
  ].join("\n");
}

/** Newest value of every field, however long ago the device last reported (30 days back). */
export function buildLatestFlux(args: { bucket: string; deviceId: string }) {
  return [
    deviceSource(args.bucket, args.deviceId, "30d"),
    // `charging_status` is a tag, so a field spans several series: newest per series, then overall.
    `  |> last()`,
    `  |> group(columns: ["_field"])`,
    `  |> sort(columns: ["_time"])`,
    `  |> last()`,
    `  |> keep(columns: ["_field", "_time", "_value", "${CHARGING_STATUS_TAG}"])`,
  ].join("\n");
}

/**
 * Window means of the charted fields, impossible samples left out, plus the share of samples
 * per window in which the inverter meter had data (`inverter_valid`).
 */
export function buildHistoryFlux(args: { bucket: string; deviceId: string; range: string; every: string }) {
  const window = [
    `  |> group(columns: ["_field"])`,
    `  |> aggregateWindow(every: ${args.every}, fn: mean, createEmpty: true, timeSrc: "_start")`,
    `  |> keep(columns: ["_field", "_time", "_value"])`,
  ];

  return [
    `data = ${deviceSource(args.bucket, args.deviceId, args.range)}`,
    ...Object.entries(HISTORY_FIELDS).flatMap(([field, [min, max]]) => [
      ``,
      `data`,
      `  |> filter(fn: (r) => r._field == "${field}")`,
      `  |> filter(fn: (r) => r._value >= ${fluxFloat(min)} and r._value <= ${fluxFloat(max)})`,
      ...window,
      `  |> yield(name: "${field}")`,
    ]),
    ``,
    `data`,
    `  |> filter(fn: (r) => r._field == "inverter_valid")`,
    `  |> toFloat()`,
    ...window,
    `  |> yield(name: "inverter_valid")`,
  ].join("\n");
}
