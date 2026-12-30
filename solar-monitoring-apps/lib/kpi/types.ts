import type { InverterField, MpptField } from "@/lib/influx/influx-schema";
import type { KpiRangePreset } from "@/lib/influx/queries";

/** Newest reading; `null` means the device did not measure it (or sent an impossible value). */
export type DeviceSnapshot = Record<MpptField | InverterField, number | null> & {
  charging_status: number | null;
  mppt_fault_code: number | null;
  inverter_valid: boolean | null;
  wifi_rssi: number | null;
};

export type LatestKpiResponse = {
  deviceId: string;
  /** Server clock when read. */
  asOf: string;
  /** Timestamp of the newest point. */
  time: string | null;
  snapshot: DeviceSnapshot;
};

/** One time window; values are means over the window. */
export type HistoryPoint = {
  t: number;
  /** Length of the window in hours (the first and last are cut short). */
  hours: number;
  pvPower: number | null;
  acPower: number | null;
  pvVoltage: number | null;
  batteryVoltage: number | null;
};

export type HistoryResponse = {
  deviceId: string;
  range: KpiRangePreset;
  asOf: string;
  points: HistoryPoint[];
};

/** Energy per calendar day in WIB, oldest first. */
export type DailyEnergy = { date: string; pvKwh: number | null; acKwh: number | null };
export type DailyResponse = { deviceId: string; days: DailyEnergy[] };
