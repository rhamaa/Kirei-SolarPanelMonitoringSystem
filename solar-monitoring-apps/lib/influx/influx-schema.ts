/**
 * Mirror of what the firmware writes (`PV-Monitoring-System`: SendDataTask, PVData, InverterData).
 * One measurement, tags `device_id` and `charging_status`, one point every 5 s.
 */
export const INFLUX_MEASUREMENT = "pv_monitoring";
export const INFLUX_DEVICE_TAG = "device_id";
export const CHARGING_STATUS_TAG = "charging_status";

type Bounds = readonly [min: number, max: number];

/** MPPT controller fields. Bounds only reject values the hardware cannot produce. */
export const MPPT_BOUNDS = {
  mppt_pv_voltage: [0, 250],
  mppt_charging_power: [0, 6000],
  mppt_charging_current: [0, 100],
  mppt_battery_voltage: [0, 100],
  mppt_load_current: [0, 100],
  mppt_load_power: [0, 6000],
} as const satisfies Record<string, Bounds>;

/**
 * PZEM-004T fields, bounded by the meter's measuring range. The firmware forwards corrupt
 * Modbus frames as they are (a 3.6 MW sample has been stored), so readers must reject them.
 */
export const INVERTER_BOUNDS = {
  inverter_ac_voltage: [80, 260],
  inverter_ac_current: [0, 100],
  inverter_ac_power: [0, 23_000],
  inverter_ac_energy: [0, 9999.99],
  inverter_ac_frequency: [45, 65],
  inverter_ac_power_factor: [0, 1],
  inverter_ac_apparent_power: [0, 26_000],
} as const satisfies Record<string, Bounds>;

export type MpptField = keyof typeof MPPT_BOUNDS;
export type InverterField = keyof typeof INVERTER_BOUNDS;

/** `PVData::chargingStatusToString` */
export const CHARGING_STATUS: Record<number, string> = {
  0: "MPPT charging",
  1: "Boost / equalizing",
  2: "Floating",
  3: "Not charging",
};

/** `PVData::printFaults`, index = bit position. */
export const FAULT_NAMES = [
  "Battery over voltage",
  "Battery overheating",
  "Charge over-current",
  "Short circuit",
  "Anti-reverse failed",
  "Controller overheated",
  "Battery not connected",
  "Output overload",
  "Memory error",
  "Battery under voltage",
  "PV over voltage",
  "Battery temperature sensor failed",
  "Controller temperature sensor failed",
] as const;

/** `kBatteryOverVoltageV` in PVData.h (24 V lead-acid). */
export const BATTERY_OVER_VOLTAGE_V = 31;

/** Alert limits from `InverterConfig` in InverterData.h. */
export const INVERTER_LIMITS = { minVoltage: 180, maxVoltage: 240, maxCurrent: 10, maxPower: 2000 } as const;
