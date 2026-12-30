import type { KpiRangePreset } from "@/lib/influx/queries";

/** Influx uses UTC; charts show operator time in WIB. */
const TIME_ZONE = "Asia/Jakarta";

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" });
const dayMonth = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, day: "numeric", month: "short" });
const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, weekday: "short" });

export function formatTick(ms: number, range: KpiRangePreset): string {
  return (range === "7d" ? dayMonth : clock).format(ms);
}

export function formatTooltipTime(ms: number): string {
  return `${dayMonth.format(ms)}, ${clock.format(ms)} WIB`;
}

/** `date` is a WIB calendar day (`YYYY-MM-DD`). */
export function formatDay(date: string, style: "weekday" | "full"): string {
  const noon = Date.parse(`${date}T12:00:00+07:00`);
  return style === "weekday" ? weekday.format(noon) : `${weekday.format(noon)} ${dayMonth.format(noon)}`;
}

/** Hour of day in WIB with fraction, e.g. 13.5. */
export function wibHour(ms: number): number {
  return ((ms + 7 * 3_600_000) % 86_400_000) / 3_600_000;
}
